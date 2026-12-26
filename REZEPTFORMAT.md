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
- "portionen" zählt Erwachsenenportionen. Ein Kind zählt als 0.75, "2 Erwachsene und 2 Kinder" sind also 3.5.
- Enthält das Rezept selbst zwei Versionen, zum Beispiel eine mit Linsen und eine mit Hack, wird die pflanzliche oder fleischlose zur Basis und die andere zur Variante "Kinder". Was in der Variante fehlt, kommt in "weglassen" oder "ersetzen".
- Alle Mengen der Basis sind so angegeben, als würden alle Portionen als Basis gekocht, und alle Mengen der Variante so, als würden alle Portionen als Variante gekocht. Beispiel: 2 Portionen, davon eine mit 100 g Linsen und eine mit 100 g Hack, ergibt "portionen": 2, in der Basis 200 g Linsen und in der Variante "ersetzen" durch 200 g Hack. Teile die Mengen nie auf, das macht die App.
- "weglassen" und "ersetzen" verweisen auf die "id" einer Zutat.
- Erfinde keine Varianten, außer ich bitte darum. Ohne Varianten ist "varianten" eine leere Liste.
- Fehlt die Dauer, lass "dauerMinuten" weg. Fehlt die Portionszahl oder ist etwas unleserlich, frag mich zuerst.
````

## Felder

| Feld | Pflicht | Bedeutung |
| --- | --- | --- |
| `titel` | ja | Name des Gerichts |
| `ernaehrung` | ja | `vegan`, `vegetarisch` oder `omni`, bezogen auf die Basis |
| `portionen` | ja | Für wie viele Erwachsenenportionen alle Mengen gelten. Ein Kind zählt als 0,75 |
| `dauerMinuten` | nein | Gesamtdauer |
| `tags` | nein | Zuerst das Thema für die Tagesregeln, dann freie Schlagwörter zum Filtern |
| `zutaten` | ja | Zutaten der Basis. Ohne `bereich` landet eine Zutat unter „Sonstiges“ |
| `schritte` | ja | Zubereitung, ein Text pro Schritt |
| `varianten` | nein | Abweichungen für die Kinder |

## Portionen und Varianten

Die App rechnet jede Menge auf eine Portion herunter und dann auf die Personen hoch: Die Erwachsenen bekommen die Basis, die Kinder die Variante. Deshalb steht beides für die volle Portionszahl im Rezept. Ob das 2 oder 4 Portionen sind, ist egal.

Beispiel für 2 Portionen mit 200 g Nudeln, 200 g Linsen und der Variante „Linsen ersetzen durch 200 g Hack“. Für 1 Erwachsenen und 2 Kinder (1,5 Portionen) ergibt das:

- Nudeln: 100 g + 150 g = 250 g
- Linsen: 100 g, nur für den Erwachsenen
- Hack: 150 g, nur für die Kinder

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
