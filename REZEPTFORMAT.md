# Rezeptformat

Mit diesem Format kommen Rezepte über **Rezepte → Importieren** in die App. Vorhandene Rezepte werden dabei nie überschrieben.

## So geht es

1. Papierrezept fotografieren und das Foto in einen Claude-Chat laden. Mehrere Rezepte auf einmal sind möglich.
2. Die Anweisung unten dazu kopieren und abschicken.
3. Die Antwort kopieren und in der App unter **Rezepte → Importieren** einfügen.

## Anweisung für den Chat

````text
Wandle die Rezepte auf den Fotos in JSON um. Mehrere Rezepte kommen zusammen in die Liste "rezepte". Antworte nur mit einem einzigen JSON-Codeblock, ohne weiteren Text.

Aufbau:
{
  "formatVersion": 1,
  "rezepte": [
    {
      "titel": "Text",
      "ernaehrung": "vegan" | "vegetarisch" | "omni",
      "portionen": Zahl,
      "dauerMinuten": Zahl,
      "tags": ["Kartoffeln", "Text"],
      "zutaten": [{ "id": "z1", "name": "Text", "menge": Zahl, "einheit": "g", "bereich": "Trockenwaren" }],
      "schritte": ["Text"],
      "varianten": [
        {
          "name": "Kinder",
          "hinzufuegen": [{ "name": "Text", "menge": Zahl, "einheit": "g", "bereich": "Kühlregal" }],
          "weglassen": ["z2"],
          "ersetzen": [{ "id": "z3", "durch": { "name": "Text", "menge": Zahl, "einheit": "g", "bereich": "Kühlregal" } }],
          "hinweise": "Text"
        }
      ]
    }
  ]
}

Regeln:
- Alles auf Deutsch. Formuliere die Schritte kurz und in eigenen Worten.
- "ernaehrung" beschreibt das Rezept ohne Varianten. "omni" heißt: mit Fleisch oder Fisch.
- "tags" beginnt mit dem Thema des Gerichts. Nimm dafür, wenn es passt, genau einen dieser Werte: Kartoffeln, Nudeln, Reis, Getreide, Hülsenfrüchte, Gemüse, Suppe, Salat, Pizza, Burger. Passen zwei gleich gut, nimm beide. Passt keiner, lass das Thema weg. Danach können freie Schlagwörter folgen, zum Beispiel "schnell".
- "name" ist die schlichte, übliche Bezeichnung der Zutat, für dieselbe Zutat immer gleich. Hinweise wie "klein geschnitten" oder "gekocht" gehören in die Schritte.
- "einheit" ist genau einer dieser Werte: g, kg, ml, l, Stück, EL, TL, Prise, Bund, Zehe, Dose, Glas, Packung, Scheibe. Rechne andere Einheiten um.
- "bereich" ist genau einer dieser Werte: Obst und Gemüse, Kühlregal, Tiefkühlung, Brot und Backwaren, Trockenwaren, Gewürze und Öle, Getränke, Sonstiges.
- "menge" ist eine Zahl mit Punkt, zum Beispiel 0.5. Bei "nach Geschmack" lässt du "menge" und "einheit" weg.
- Jede Zutat bekommt eine eigene "id": z1, z2, z3 und so weiter.
- Mengen in Varianten gelten für dieselbe Portionszahl wie das Rezept.
- "weglassen" und "ersetzen" verweisen auf die "id" einer Zutat.
- Schlage keine Varianten vor, außer ich bitte darum. Ohne Varianten ist "varianten" eine leere Liste.
- Fehlt die Dauer, lass "dauerMinuten" weg. Fehlt die Portionszahl oder ist etwas unleserlich, frag mich zuerst.
````

## Felder

| Feld | Pflicht | Bedeutung |
| --- | --- | --- |
| `titel` | ja | Name des Gerichts |
| `ernaehrung` | ja | `vegan`, `vegetarisch` oder `omni`, bezogen auf die Basis |
| `portionen` | ja | Für wie viele Portionen alle Mengen gelten |
| `dauerMinuten` | nein | Gesamtdauer |
| `tags` | nein | Zuerst das Thema für die Tagesregeln, dann freie Schlagwörter zum Filtern |
| `zutaten` | ja | Zutaten der Basis. Ohne `bereich` landet eine Zutat unter „Sonstiges“ |
| `schritte` | ja | Zubereitung, ein Text pro Schritt |
| `varianten` | nein | Abweichungen für die Kinder |

## Tags und Tagesregeln

Die Tagesregeln im Wochenplan finden Rezepte über ihre Tags. Ist montags „Kartoffeln“ eingestellt, kommen nur Rezepte mit genau diesem Tag infrage. Die Schreibweise muss deshalb übereinstimmen: „Kartoffeln“, nicht „Kartoffel“ oder „Kartoffelgericht“.

Die Themenliste in der Anweisung ist ein Vorschlag und kann geändert werden. Die App prüft sie beim Import nicht, eigene Tags bleiben erlaubt.

„Zuletzt gekocht“ gehört nicht in dieses Format. Das Datum setzt die App selbst.

## Beispiel

```json
{
  "formatVersion": 1,
  "rezepte": [
    {
      "titel": "Linsenbolognese",
      "ernaehrung": "vegan",
      "portionen": 4,
      "dauerMinuten": 35,
      "tags": ["Nudeln", "schnell"],
      "zutaten": [
        { "id": "z1", "name": "Nudeln", "menge": 400, "einheit": "g", "bereich": "Trockenwaren" },
        { "id": "z2", "name": "Rote Linsen", "menge": 200, "einheit": "g", "bereich": "Trockenwaren" },
        { "id": "z3", "name": "Passierte Tomaten", "menge": 500, "einheit": "ml", "bereich": "Trockenwaren" },
        { "id": "z4", "name": "Karotten", "menge": 2, "einheit": "Stück", "bereich": "Obst und Gemüse" },
        { "id": "z5", "name": "Salz", "bereich": "Gewürze und Öle" }
      ],
      "schritte": [
        "Karotten klein schneiden und anbraten.",
        "Linsen und Tomaten zugeben und köcheln, bis die Linsen weich sind.",
        "Nudeln kochen und mit der Soße servieren."
      ],
      "varianten": [
        {
          "name": "Kinder",
          "hinzufuegen": [
            { "name": "Hackfleisch", "menge": 200, "einheit": "g", "bereich": "Kühlregal" }
          ],
          "weglassen": [],
          "ersetzen": [
            { "id": "z1", "durch": { "name": "Buchstabennudeln", "menge": 400, "einheit": "g", "bereich": "Trockenwaren" } }
          ],
          "hinweise": "Soße für die Kinder abnehmen und pürieren. Hack separat braten und nur dort untermischen."
        }
      ]
    }
  ]
}
```
