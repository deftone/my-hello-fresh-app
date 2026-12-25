export const ZUSTAENDE = ['frisch', 'offen', 'gekocht'] as const
export type Zustand = (typeof ZUSTAENDE)[number]

export const ZUSTAND_TEXT: Record<Zustand, string> = { frisch: 'Frisch oder zu', offen: 'Geöffnet', gekocht: 'Gekocht' }

/** Richtwerte in Tagen im Kühlschrank. 0 heißt: noch heute verbrauchen. */
interface Richtwert {
  /** Der Zustand, der ohne weitere Angabe gemeint ist. */
  ueblich: Zustand
  tage: Partial<Record<Zustand, number>>
  heikel: boolean
}

type Zeile = [ueblich: Zustand, frisch: number | null, offen: number | null, gekocht: number | null, namen: string]

/** Heikles verdirbt, ohne dass man es immer riecht. Die Werte sind deshalb bewusst knapp. */
const HEIKEL: Zeile[] = [
  ['frisch', 0, 0, 2, 'Hackfleisch, Hack, Rinderhack, Schweinehack, Rinderhackfleisch, Mett, Tatar, Hackepeter'],
  ['frisch', 1, 1, 2, 'Bratwurst, Bratwürste, Cevapcici, Burgerpatties, Leber, Hühnerleber'],
  ['frisch', 1, 1, 2, 'Hähnchen, Hähnchenbrust, Hähnchenbrustfilet, Hähnchenfilet, Hähnchenschenkel, Hähnchenflügel, Huhn, Hühnchen, Hühnerfleisch, Suppenhuhn, Pute, Putenbrust, Putenschnitzel, Putenfleisch, Geflügel, Ente, Gans'],
  ['frisch', 1, 1, 1, 'Fisch, Fischfilet, Lachs, Lachsfilet, Kabeljau, Seelachs, Forelle, Dorade, Rotbarsch, Zander, Scholle, Pangasius, Heilbutt, Garnelen, Shrimps, Krabben, Muscheln, Tintenfisch, Meeresfrüchte, Sushi'],
  ['offen', null, 2, 1, 'Räucherlachs, Räucherfisch, Graved Lachs, Thunfisch, Sardinen, Makrele, Matjes, Hering, Rollmops, Fischsalat'],
  ['gekocht', null, null, 1, 'Fischstäbchen, Backfisch, Fischsuppe, Paella'],
  ['gekocht', null, null, 2, 'Frikadellen, Buletten, Bolognese, Hackbraten, Hackbällchen, Hühnersuppe, Hühnerfrikassee, Chicken Nuggets, Geschnetzeltes, Königsberger Klopse, Chili con Carne'],
  // In warm gestandenem Reis können sich Keime vermehren, die das Aufwärmen überstehen.
  ['gekocht', null, null, 1, 'Reis, Basmatireis, Jasminreis, Risotto, Reispfanne, Milchreis'],
  ['frisch', 1, 1, 1, 'Sprossen, Sojasprossen, Mungobohnensprossen'],
  ['gekocht', 1, 1, 1, 'Tiramisu, Mousse au Chocolat, Eischnee, Selbstgemachte Mayonnaise'],
]

const UEBRIGES: Zeile[] = [
  // Fleisch und Wurst
  ['frisch', 2, 2, 2, 'Fleisch, Rindfleisch, Rinderfilet, Steak, Rouladen, Schweinefleisch, Schnitzel, Kotelett, Schweinefilet, Lammfleisch, Lamm, Gulasch, Braten, Kassler, Suppenfleisch'],
  ['offen', 7, 3, 3, 'Aufschnitt, Wurst, Kochschinken, Gekochter Schinken, Schinken, Putenaufschnitt, Lyoner, Mortadella, Fleischwurst, Leberwurst, Teewurst, Mettwurst, Jagdwurst, Bierschinken, Sülze'],
  ['offen', 7, 3, 2, 'Wiener, Wiener Würstchen, Würstchen, Bockwurst, Weißwurst, Leberkäse'],
  ['offen', 14, 7, 3, 'Salami, Roher Schinken, Rohschinken, Serranoschinken, Parmaschinken, Speck, Bacon, Speckwürfel, Chorizo, Cabanossi'],
  // Milchprodukte und Eier
  ['offen', 7, 3, null, 'Milch, Vollmilch, Frischmilch, Fettarme Milch, H-Milch, Kakao, Laktosefreie Milch'],
  ['offen', 7, 3, null, 'Sahne, Schlagsahne, Kochsahne, Kondensmilch, Buttermilch, Kefir, Ayran, Molke'],
  ['offen', 10, 4, null, 'Joghurt, Naturjoghurt, Fruchtjoghurt, Griechischer Joghurt, Skyr, Quark, Kräuterquark, Magerquark, Schmand, Saure Sahne, Crème fraîche, Pudding, Grießbrei, Dickmilch'],
  ['offen', 14, 5, null, 'Frischkäse, Kräuterfrischkäse, Hüttenkäse, Körniger Frischkäse, Ricotta, Mascarpone'],
  ['offen', 10, 3, null, 'Mozzarella, Burrata'],
  ['offen', 14, 7, null, 'Feta, Schafskäse, Hirtenkäse, Halloumi, Grillkäse, Ziegenkäse, Camembert, Brie, Weichkäse, Gorgonzola, Blauschimmelkäse'],
  ['offen', 21, 10, null, 'Käse, Scheibenkäse, Käsescheiben, Gouda, Emmentaler, Edamer, Butterkäse, Tilsiter, Cheddar, Schmelzkäse, Raclettekäse, Bergkäse'],
  ['offen', 14, 5, null, 'Geriebener Käse, Reibekäse, Streukäse'],
  ['offen', 60, 28, null, 'Parmesan, Hartkäse, Pecorino, Grana Padano'],
  ['offen', 30, 21, null, 'Butter, Margarine, Kräuterbutter, Vegane Butter'],
  ['frisch', 14, null, 7, 'Eier, Ei, Hühnereier'],
  ['offen', null, 1, null, 'Eigelb, Eiweiß, Eidotter'],
  // Pflanzliche Alternativen
  ['offen', 14, 4, null, 'Hafermilch, Haferdrink, Sojamilch, Sojadrink, Mandelmilch, Mandeldrink, Reismilch, Reisdrink, Kokosdrink, Pflanzenmilch, Erbsenmilch, Cashewmilch'],
  ['offen', 14, 4, null, 'Hafersahne, Sojasahne, Pflanzensahne, Kochcreme, Hafercuisine, Sojacuisine, Mandelcuisine'],
  ['offen', 14, 5, null, 'Sojajoghurt, Kokosjoghurt, Haferjoghurt, Mandeljoghurt, Pflanzenjoghurt, Veganer Joghurt, Veganer Quark, Veganer Frischkäse, Veganer Pudding, Sojapudding'],
  ['offen', 14, 7, null, 'Veganer Käse, Vegane Käsescheiben, Veganer Reibekäse, Veganer Feta, Veganer Schmelz'],
  ['offen', 14, 3, 3, 'Tofu, Naturtofu, Seidentofu, Kräutertofu, Tempeh, Seitan'],
  ['offen', 14, 4, 3, 'Räuchertofu'],
  ['offen', 7, 3, 3, 'Veganes Hack, Vegane Wurst, Veganer Aufschnitt, Vegane Würstchen, Vegane Schnitzel, Veganes Schnitzel, Vegane Bratwurst, Veganes Geschnetzeltes, Sojageschnetzeltes, Sojahack, Vegane Burger, Falafel, Gemüsefrikadellen, Gemüsebratlinge, Bratlinge'],
  // Aufstriche, Soßen und Eingemachtes
  ['offen', 10, 4, 4, 'Hummus, Guacamole, Zaziki, Tsatsiki, Dip, Kräuterdip, Baba Ganoush, Linsenaufstrich'],
  ['offen', 30, 7, null, 'Aufstrich, Vegane Aufstriche, Veganer Aufstrich, Brotaufstrich, Gemüseaufstrich, Streichcreme, Pastete, Paprikaaufstrich, Tomatenaufstrich'],
  ['offen', 30, 60, null, 'Erdnussbutter, Erdnussmus, Mandelmus, Cashewmus, Nussmus, Tahin, Sesammus, Nutella, Schokocreme, Schokoaufstrich, Honig, Ahornsirup, Agavendicksaft'],
  ['offen', 60, 28, null, 'Marmelade, Konfitüre, Fruchtaufstrich, Gelee, Pflaumenmus'],
  ['offen', 30, 4, 4, 'Tomatensoße, Nudelsoße, Pastasoße, Passierte Tomaten, Gehackte Tomaten, Stückige Tomaten, Dosentomaten, Tomatenpassata, Passata, Pizzasoße, Arrabbiata, Tomatensugo'],
  ['offen', 30, 7, null, 'Tomatenmark'],
  ['offen', 30, 10, 4, 'Pesto, Rotes Pesto, Grünes Pesto, Basilikumpesto, Currypaste, Harissa'],
  ['offen', 60, 42, null, 'Ketchup, Senf, Sojasoße, Grillsoße, Barbecuesoße, Meerrettich, Sriracha, Sambal Oelek, Worcestersoße, Teriyakisoße, Süßsaure Soße, Misopaste'],
  ['offen', 60, 21, null, 'Mayonnaise, Mayo, Remoulade, Vegane Mayo, Salatmayonnaise, Salatdressing, Dressing, Salatsoße'],
  ['offen', 60, 21, null, 'Gewürzgurken, Saure Gurken, Essiggurken, Cornichons, Oliven, Kapern, Getrocknete Tomaten, Peperoni, Silberzwiebeln, Eingelegte Paprika, Artischockenherzen, Jalapenos'],
  ['offen', 30, 5, 3, 'Sauerkraut, Rotkohl aus dem Glas, Rote Bete eingelegt, Kimchi'],
  ['offen', 30, 7, 4, 'Apfelmus, Apfelmark, Kompott, Rote Grütze, Fruchtmus, Kirschen im Glas'],
  ['offen', 30, 3, 3, 'Kokosmilch, Kokoscreme'],
  ['offen', 30, 3, 3, 'Kichererbsen, Kidneybohnen, Weiße Bohnen, Schwarze Bohnen, Bohnen, Mais, Baked Beans, Linsen, Rote Linsen, Berglinsen, Tellerlinsen, Ananas aus der Dose, Pfirsiche aus der Dose'],
  ['offen', 30, 4, 3, 'Gemüsebrühe, Brühe, Fond, Gemüsefond'],
  // Getränke
  ['offen', 30, 4, null, 'Saft, Apfelsaft, Orangensaft, Traubensaft, Multivitaminsaft, Karottensaft, Tomatensaft, Kirschsaft, Smoothie, Limonade, Apfelschorle, Eistee'],
  ['offen', 60, 4, null, 'Wein, Weißwein, Rotwein, Sekt'],
  // Gemüse
  ['frisch', 21, 5, 3, 'Karotten, Möhren, Mohrrüben, Rote Bete, Pastinaken, Petersilienwurzel, Sellerie, Knollensellerie, Steckrübe, Rettich'],
  ['frisch', 21, 4, 3, 'Weißkohl, Rotkohl, Spitzkohl, Wirsing, Kohl, Blaukraut'],
  ['frisch', 7, 3, 3, 'Blumenkohl, Romanesco, Rosenkohl, Grünkohl, Kohlrabi, Fenchel, Chinakohl, Stangensellerie, Staudensellerie, Lauch, Porree'],
  ['frisch', 4, 2, 3, 'Brokkoli, Spargel, Grüne Bohnen, Buschbohnen, Zuckerschoten, Erbsen, Pak Choi, Mangold, Artischocken, Maiskolben, Edamame'],
  ['frisch', 7, 3, 3, 'Paprika, Rote Paprika, Gelbe Paprika, Spitzpaprika, Zucchini, Aubergine, Tomaten, Cherrytomaten, Kirschtomaten, Rispentomaten, Chili-Schoten, Chilischoten, Peperonischoten'],
  ['frisch', 6, 3, null, 'Gurke, Salatgurke, Minigurken, Radieschen'],
  ['frisch', 3, 2, 2, 'Pilze, Champignons, Kräuterseitlinge, Pfifferlinge, Austernpilze, Shiitake, Steinpilze'],
  ['frisch', 2, 1, 2, 'Spinat, Blattspinat, Babyspinat, Rucola, Feldsalat, Pflücksalat, Salatmischung, Schnittsalat, Bärlauch'],
  ['frisch', 5, 2, null, 'Salat, Kopfsalat, Eisbergsalat, Romanasalat, Blattsalat, Eichblattsalat, Endiviensalat, Chicorée, Radicchio'],
  ['frisch', 14, 4, 3, 'Kürbis, Hokkaido, Hokkaidokürbis, Butternut, Butternutkürbis'],
  ['frisch', 14, 2, 3, 'Kartoffeln, Süßkartoffeln, Pellkartoffeln, Salzkartoffeln'],
  ['offen', 14, 3, 3, 'Zwiebeln, Rote Zwiebeln, Schalotten, Knoblauch'],
  ['frisch', 5, 3, null, 'Lauchzwiebeln, Frühlingszwiebeln'],
  ['frisch', 21, 14, null, 'Ingwer, Kurkuma, Zitronengras'],
  ['frisch', 5, 3, null, 'Kräuter, Petersilie, Schnittlauch, Basilikum, Dill, Koriander, Minze, Thymian, Rosmarin, Salbei, Suppengrün'],
  // Obst
  ['frisch', 21, 2, 4, 'Äpfel, Apfel'],
  ['frisch', 7, 2, 3, 'Birnen, Pflaumen, Zwetschgen, Kiwis, Kiwi, Mango, Mangos, Granatapfel, Kaki, Ananas'],
  ['frisch', 4, 2, 3, 'Pfirsiche, Nektarinen, Aprikosen, Kirschen, Papaya, Feigen'],
  ['frisch', 2, 1, 3, 'Erdbeeren, Himbeeren, Brombeeren, Beeren, Johannisbeeren'],
  ['frisch', 6, 2, 3, 'Blaubeeren, Heidelbeeren, Trauben, Weintrauben, Stachelbeeren'],
  ['frisch', 14, 4, null, 'Zitronen, Limetten, Orangen, Mandarinen, Clementinen, Grapefruit'],
  ['frisch', 4, 1, null, 'Avocado, Avocados, Bananen'],
  ['frisch', 7, 2, null, 'Melone, Wassermelone, Honigmelone, Galiamelone'],
  ['offen', null, 1, null, 'Obstsalat, Geschnittenes Obst'],
  // Teig, Brot und Süßes
  ['offen', 7, 2, 3, 'Pizzateig, Blätterteig, Teig, Hefeteig, Mürbeteig, Frische Nudeln, Gnocchi, Tortellini, Ravioli, Maultaschen, Schupfnudeln, Spätzle, Knödel, Klöße'],
  ['offen', 5, 4, null, 'Brot, Toastbrot, Toast, Brötchen, Tortillas, Weizentortillas, Wraps, Fladenbrot'],
  ['frisch', 3, 3, null, 'Kuchen, Obstkuchen, Käsekuchen, Muffins, Apfelkuchen'],
  ['frisch', 1, 1, null, 'Torte, Sahnetorte'],
  ['frisch', 10, 10, null, 'Hefe, Frische Hefe'],
  // Fertig Gekochtes
  ['gekocht', null, null, 3, 'Nudeln, Spaghetti, Penne, Vollkornnudeln, Couscous, Bulgur, Quinoa, Hirse, Polenta, Kartoffelpüree, Kartoffelbrei, Bratkartoffeln, Ofenkartoffeln, Ofengemüse, Gemüse, Pommes'],
  ['gekocht', null, null, 3, 'Suppe, Gemüsesuppe, Tomatensuppe, Kürbissuppe, Kartoffelsuppe, Linsensuppe, Eintopf, Gemüseeintopf, Erbsensuppe'],
  ['gekocht', null, null, 3, 'Chili, Chili sin Carne, Curry, Gemüsecurry, Linsencurry, Dal, Linsenbolognese, Ratatouille, Gemüsepfanne, Shakshuka'],
  ['gekocht', null, 3, 3, 'Soße, Bratensoße, Rahmsoße, Käsesoße, Bechamelsoße, Pilzsoße'],
  ['gekocht', null, null, 2, 'Auflauf, Nudelauflauf, Kartoffelauflauf, Kartoffelgratin, Gratin, Lasagne, Gemüselasagne, Quiche, Pizza, Pfannkuchen, Waffeln, Kaiserschmarrn, Omelett, Rührei, Bratreis'],
  ['gekocht', null, 2, 2, 'Kartoffelsalat, Nudelsalat, Couscoussalat, Bohnensalat, Linsensalat, Krautsalat, Eiersalat, Reissalat'],
]

/** Macht auch Schreibweisen der Spracherkennung vergleichbar, z. B. „Tomatensauce“ und „Tomatensoße“. */
export function haltbarkeitsSchluessel(name: string): string {
  const klein = name.trim().toLocaleLowerCase('de').replace(/ß/g, 'ss').replace(/sauce/g, 'sosse').replace(/[\s-]+/g, ' ')
  return klein.length > 4 ? klein.replace(/n$/, '') : klein
}

const RICHTWERTE = new Map<string, Richtwert>()
for (const [zeilen, heikel] of [[HEIKEL, true], [UEBRIGES, false]] as const) {
  for (const [ueblich, frisch, offen, gekocht, namen] of zeilen) {
    const tage: Richtwert['tage'] = {}
    if (frisch !== null) tage.frisch = frisch
    if (offen !== null) tage.offen = offen
    if (gekocht !== null) tage.gekocht = gekocht
    for (const name of namen.split(', ')) {
      const schluessel = haltbarkeitsSchluessel(name)
      RICHTWERTE.set(schluessel, { ueblich, tage, heikel })
    }
  }
}
export const ANZAHL_RICHTWERTE = RICHTWERTE.size
export const ALLE_NAMEN = [...HEIKEL, ...UEBRIGES].flatMap((z) => z[4].split(', '))

const PFLANZLICH = /vegan|vegetarisch|veggie|soja|tofu|pflanzlich/
const FISCH = /fisch|lachs|garnele|shrimp|muschel/
const TIERISCH_HEIKEL = /(^| )(hack|mett)|hähnchen|hühn|huhn|pute|geflügel/

export function istBekannt(name: string): boolean {
  return RICHTWERTE.has(haltbarkeitsSchluessel(name))
}

/** Sucht erst den ganzen Namen, dann das wichtigste Wort, z. B. „Kichererbsen-Curry“ bei „Curry“. */
function findeRichtwert(schluessel: string, pflanzlich: boolean): Richtwert | undefined {
  const genau = RICHTWERTE.get(schluessel)
  if (genau) return genau
  const passt = (r: Richtwert | undefined) => (r && !(pflanzlich && r.heikel) ? r : undefined)
  // „Nudeln mit Paprikasoße“ sind vor allem Nudeln.
  const woerter = schluessel.split(/ (?:mit|in|auf|an|aus) /)[0]!.split(' ').map(haltbarkeitsSchluessel).reverse()
  for (const wort of woerter) {
    const ganz = passt(RICHTWERTE.get(wort))
    if (ganz) return ganz
    // Zusammengesetzte Wörter: Das längste bekannte Ende zählt, „Datteltomate“ ist eine Tomate.
    for (let i = 1; i <= wort.length - 4; i++) {
      const ende = passt(RICHTWERTE.get(wort.slice(i)))
      if (ende) return ende
    }
  }
  return undefined
}

export interface Haltbarkeit {
  zustand: Zustand
  /** Fehlt, wenn die App das Lebensmittel nicht kennt. */
  tage?: number
  heikel: boolean
}

/** Von Reste-Gerichten, die nicht in der Liste stehen, nimmt die App vorsichtig zwei Tage an. */
const RESTE_TAGE = 2

export function schaetzeHaltbarkeit(name: string, zustand?: Zustand, rest = false): Haltbarkeit {
  const schluessel = haltbarkeitsSchluessel(name)
  const pflanzlich = PFLANZLICH.test(schluessel)
  const richtwert = findeRichtwert(schluessel, pflanzlich)
  const gewaehlt = zustand ?? (rest ? 'gekocht' : (richtwert?.ueblich ?? 'frisch'))
  // Fehlt der Wert für diesen Zustand, gilt vorsichtshalber der kürzeste bekannte.
  let tage = richtwert && (richtwert.tage[gewaehlt] ?? Math.min(...Object.values(richtwert.tage)))
  if (rest) tage = Math.min(tage ?? RESTE_TAGE, 3)

  // Heikle Zutaten im Namen begrenzen die Dauer, auch wenn das Gericht selbst länger hielte.
  const fisch = !pflanzlich && FISCH.test(schluessel)
  const heikel = (richtwert?.heikel ?? false) || fisch || (!pflanzlich && TIERISCH_HEIKEL.test(schluessel))
  if (heikel && !richtwert?.heikel) tage = Math.min(tage ?? 1, fisch || gewaehlt === 'frisch' ? 1 : 2)
  return { zustand: gewaehlt, tage, heikel }
}
