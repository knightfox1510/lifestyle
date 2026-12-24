/**
 * Drinks: types and brands sold in India and abroad, with their usual strength (ABV, % by volume) and energy.
 * Energy per 100 ml = alcohol (ABV × 0.789 g/ml × 7.1 kcal/g) + carbohydrate × 4, unless the label gives a figure
 * (liqueurs, sweet drinks, cocktails). Strengths vary by batch and country: these are the common Indian bottlings
 * where they differ, rounded. Pure data and maths.
 */
export type DrinkKind = "beer" | "wine" | "whisky" | "rum" | "vodka" | "gin" | "brandy" | "tequila" | "liqueur" | "cider" | "indian" | "asian" | "mead" | "cocktail";

export type Drink = {
  id: string;
  name: string;
  kind: DrinkKind;
  /** Alcohol by volume, %. */
  abv: number;
  /** kcal per 100 ml. */
  kcal100: number;
  brand: boolean;
  aliases: string[];
  /** Cocktails come as one drink: its size. */
  serveMl?: number;
};

export type Serving = { key: string; label: string; ml: number };

export const KIND_LABEL: Record<DrinkKind, string> = {
  beer: "Beer", wine: "Wine", whisky: "Whisky", rum: "Rum", vodka: "Vodka", gin: "Gin", brandy: "Brandy", tequila: "Tequila & mezcal",
  liqueur: "Liqueurs", cider: "Cider, seltzer & breezers", indian: "Feni, toddy & desi", asian: "Sake, soju & more", mead: "Mead", cocktail: "Cocktails",
};
export const KIND_ICON: Record<DrinkKind, string> = { beer: "🍺", wine: "🍷", whisky: "🥃", rum: "🥃", vodka: "🍸", gin: "🍸", brandy: "🥃", tequila: "🥃", liqueur: "🍶", cider: "🍏", indian: "🥥", asian: "🍶", mead: "🍯", cocktail: "🍹" };

const PEGS: Serving[] = [
  { key: "small_peg", label: "Small peg (30 ml)", ml: 30 },
  { key: "large_peg", label: "Large peg (60 ml)", ml: 60 },
  { key: "patiala", label: "Patiala peg (90 ml)", ml: 90 },
  { key: "shot_44", label: "US shot (44 ml)", ml: 44 },
  { key: "quarter", label: "Quarter (180 ml)", ml: 180 },
  { key: "half", label: "Half / pint (375 ml)", ml: 375 },
  { key: "bottle_750", label: "Bottle (750 ml)", ml: 750 },
];
export const SERVINGS: Record<DrinkKind, Serving[]> = {
  beer: [
    { key: "bottle_330", label: "Bottle / can (330 ml)", ml: 330 },
    { key: "can_500", label: "Can (500 ml)", ml: 500 },
    { key: "bottle_650", label: "Big bottle (650 ml)", ml: 650 },
    { key: "mug_300", label: "Mug (300 ml)", ml: 300 },
    { key: "pint", label: "Pint (568 ml)", ml: 568 },
    { key: "pitcher", label: "Pitcher (1.5 L)", ml: 1500 },
    { key: "tower", label: "Tower (3 L)", ml: 3000 },
  ],
  wine: [
    { key: "glass_150", label: "Glass (150 ml)", ml: 150 },
    { key: "glass_250", label: "Large glass (250 ml)", ml: 250 },
    { key: "flute", label: "Flute (125 ml)", ml: 125 },
    { key: "fortified", label: "Small glass (75 ml)", ml: 75 },
    { key: "bottle_750", label: "Bottle (750 ml)", ml: 750 },
  ],
  whisky: PEGS, rum: PEGS, vodka: PEGS, gin: PEGS, brandy: PEGS,
  tequila: [{ key: "shot", label: "Shot (30 ml)", ml: 30 }, { key: "large_peg", label: "Large peg (60 ml)", ml: 60 }, { key: "bottle_750", label: "Bottle (750 ml)", ml: 750 }],
  liqueur: [{ key: "small_peg", label: "Small peg (30 ml)", ml: 30 }, { key: "large_peg", label: "Large peg (60 ml)", ml: 60 }],
  cider: [{ key: "bottle_275", label: "Bottle (275 ml)", ml: 275 }, { key: "bottle_330", label: "Bottle / can (330 ml)", ml: 330 }, { key: "can_500", label: "Can (500 ml)", ml: 500 }],
  indian: [{ key: "small_peg", label: "Small peg (30 ml)", ml: 30 }, { key: "large_peg", label: "Large peg (60 ml)", ml: 60 }, { key: "glass_250", label: "Glass (250 ml)", ml: 250 }, { key: "quarter", label: "Quarter (180 ml)", ml: 180 }],
  asian: [{ key: "cup_60", label: "Small cup (60 ml)", ml: 60 }, { key: "glass_150", label: "Glass (150 ml)", ml: 150 }, { key: "bottle_360", label: "Bottle (360 ml)", ml: 360 }],
  mead: [{ key: "glass_150", label: "Glass (150 ml)", ml: 150 }, { key: "bottle_330", label: "Bottle (330 ml)", ml: 330 }, { key: "bottle_750", label: "Bottle (750 ml)", ml: 750 }],
  cocktail: [],
};

/** Mixers for spirits: their sugar is empty energy too (per 100 ml). */
export const MIXERS = [
  { key: "none", label: "Neat / on the rocks", kcal100: 0, ml: 0 },
  { key: "soda", label: "Soda or water", kcal100: 0, ml: 150 },
  { key: "cola", label: "Cola", kcal100: 42, ml: 150 },
  { key: "diet", label: "Diet cola", kcal100: 0, ml: 150 },
  { key: "tonic", label: "Tonic", kcal100: 34, ml: 150 },
  { key: "ginger", label: "Ginger ale", kcal100: 35, ml: 150 },
  { key: "juice", label: "Juice", kcal100: 45, ml: 150 },
  { key: "sprite", label: "Lemonade / Sprite", kcal100: 40, ml: 150 },
] as const;
export type MixerKey = (typeof MIXERS)[number]["key"];

const ETHANOL = 0.789; // g per ml
const KCAL_PER_G = 7.1;
/** kcal per 100 ml from strength and carbs (g per 100 ml). */
const energy = (abv: number, carbs: number) => Math.round(abv * ETHANOL * KCAL_PER_G + carbs * 4);

// name | kind | abv | carbs g/100 ml, or "=kcal" for a label figure | brand (b) or type (t) | aliases
const ROWS = `
Lager (regular beer)|beer|4.8|3.3|t|beer,bear,biyar,chilled beer
Strong beer|beer|7.5|4.5|t|strong beer,super strong,8 percent beer
Light beer|beer|4.2|1.5|t|lite beer,low carb beer
Wheat beer (wit / hefeweizen)|beer|5|3.5|t|wheat,wit,witbier,weiss,hefeweizen
Stout|beer|5|4|t|stout,porter,dark beer
IPA (craft)|beer|6.5|4|t|ipa,india pale ale,craft beer,hoppy
Double IPA|beer|8|5.5|t|dipa,imperial ipa
Craft lager|beer|5|3.5|t|craft lager,microbrewery beer,draught,draft,brewpub
Belgian ale|beer|7.5|4|t|belgian,tripel,dubbel
Non-alcoholic beer|beer|0.5|=22|t|0.0,zero alcohol beer,alcohol free beer,na beer
Kingfisher Premium|beer|4.8|3.3|b|kingfisher,kf,kf premium,kf mild
Kingfisher Strong|beer|8|4.5|b|kf strong,kingfisher strong
Kingfisher Ultra|beer|4.8|3.2|b|kf ultra
Kingfisher Ultra Witbier|beer|5|3.5|b|kf witbier,kf ultra wit
Budweiser|beer|5|3.4|b|bud,budweiser premium
Budweiser Magnum|beer|7.5|4.2|b|bud magnum
Bud Light|beer|4.2|1.5|b|
Budweiser 0.0|beer|0.05|=20|b|bud zero
Tuborg Green|beer|4.7|3.3|b|tuborg
Tuborg Strong|beer|7.5|4.3|b|
Carlsberg Elephant|beer|7.2|4.3|b|elephant,carlsberg strong
Carlsberg Smooth|beer|4.6|3.2|b|carlsberg
Heineken|beer|5|3.2|b|
Heineken 0.0|beer|0.05|=21|b|heineken zero
Corona Extra|beer|4.5|3.3|b|corona
Stella Artois|beer|5|3.3|b|stella
Hoegaarden|beer|4.9|3.6|b|hoegaarden wit
Bira 91 White|beer|4.7|3.8|b|bira,bira white
Bira 91 Blonde|beer|4.9|3.5|b|bira blonde
Bira 91 Boom|beer|7.5|4.5|b|bira boom,bira strong
Simba Wit|beer|4.7|3.6|b|simba
Haywards 5000|beer|7|4.4|b|haywards
Knock Out|beer|8|4.6|b|knockout
Godfather Super Strong|beer|7.5|4.5|b|godfather
Thunderbolt|beer|8|4.6|b|thunder bolt
Guinness Draught|beer|4.2|3.2|b|guinness
Guinness Foreign Extra Stout|beer|7.5|4.5|b|guinness extra
Asahi Super Dry|beer|5|3|b|asahi
Sapporo Premium|beer|4.9|3|b|sapporo
Kirin Ichiban|beer|5|3|b|kirin
Peroni Nastro Azzurro|beer|5.1|3.3|b|peroni
Miller Genuine Draft|beer|4.7|3.3|b|miller
Erdinger Weissbier|beer|5.3|3.8|b|erdinger
Paulaner Hefe-Weissbier|beer|5.5|3.8|b|paulaner
Leffe Blonde|beer|6.6|4.5|b|leffe
Duvel|beer|8.5|3.9|b|
Chimay Blue|beer|9|4.5|b|chimay
BrewDog Punk IPA|beer|5.4|3.3|b|punk ipa,brewdog
Red wine|wine|13.5|2.6|t|wine,red wine,shiraz,cabernet,merlot,sharab
White wine|wine|12|2.6|t|white wine,sauvignon blanc,chardonnay,chenin
Rosé|wine|12|3.5|t|rose wine,rosé
Sparkling wine (brut)|wine|12|1.5|t|sparkling,bubbly,cava
Prosecco|wine|11|1.5|t|
Champagne|wine|12|1.5|t|
Sweet / dessert wine|wine|12|=160|t|dessert wine,sweet wine,late harvest
Port|wine|20|=160|t|port wine,tawny,ruby port
Sherry (dry)|wine|17.5|=117|t|sherry,fino
Sula Shiraz|wine|13.5|2.6|b|sula red
Sula Sauvignon Blanc|wine|12|2.6|b|sula white
Sula Brut|wine|12|1.5|b|sula sparkling
Grover Zampa La Réserve|wine|13.5|2.6|b|grover,grover zampa
Fratelli Sette|wine|14|2.6|b|fratelli
Jacob's Creek Shiraz Cabernet|wine|13.5|2.6|b|jacobs creek
Yellow Tail Shiraz|wine|13.5|3.5|b|yellow tail
Whisky (Indian, 42.8%)|whisky|42.8|0|t|whisky,whiskey,daru,peg,indian whisky
Scotch whisky (40%)|whisky|40|0|t|scotch,blended scotch
Single malt|whisky|43|0|t|single malt,malt
Bourbon|whisky|40|0|t|bourbon,american whiskey
McDowell's No.1|whisky|42.8|0|b|mcdowells,mc dowell,mcd,mc,no 1
Royal Stag|whisky|42.8|0|b|rs,royal stag
Officer's Choice|whisky|42.8|0|b|oc,officers choice
Imperial Blue|whisky|42.8|0|b|ib,imperial blue
Blenders Pride|whisky|42.8|0|b|bp,blenders
Royal Challenge|whisky|42.8|0|b|rc
Signature|whisky|42.8|0|b|
Antiquity Blue|whisky|42.8|0|b|antiquity
8PM|whisky|42.8|0|b|eight pm
Bagpiper|whisky|42.8|0|b|
Director's Special|whisky|42.8|0|b|ds
Sterling Reserve B7|whisky|42.8|0|b|sterling
100 Pipers|whisky|42.8|0|b|hundred pipers
Teacher's Highland Cream|whisky|42.8|0|b|teachers
Black Dog|whisky|42.8|0|b|
Vat 69|whisky|42.8|0|b|vat
Ballantine's|whisky|40|0|b|ballantines
Johnnie Walker Red Label|whisky|40|0|b|red label,jw red
Johnnie Walker Black Label|whisky|40|0|b|black label,jw black
Johnnie Walker Double Black|whisky|40|0|b|double black
Chivas Regal 12|whisky|40|0|b|chivas
Jameson|whisky|40|0|b|
Jack Daniel's|whisky|40|0|b|jd,jack daniels
Jim Beam|whisky|40|0|b|
Glenfiddich 12|whisky|40|0|b|glenfiddich
The Glenlivet 12|whisky|40|0|b|glenlivet
Monkey Shoulder|whisky|40|0|b|
Amrut Fusion|whisky|50|0|b|amrut
Amrut Single Malt|whisky|46|0|b|
Paul John Brilliance|whisky|46|0|b|paul john
Indri Trini|whisky|46|0|b|indri
Rampur Double Cask|whisky|45|0|b|rampur
Suntory Toki|whisky|43|0|b|toki
Rum (dark)|rum|42.8|0|t|rum,dark rum,daru
White rum|rum|40|0|t|white rum,light rum
Spiced rum|rum|35|=215|t|spiced rum
Old Monk|rum|42.8|0|b|old monk,om,monk
McDowell's No.1 Celebration Rum|rum|42.8|0|b|celebration rum,mcdowells rum
Bacardi Carta Blanca|rum|40|0|b|bacardi,bacardi white
Bacardi Black|rum|40|0|b|
Captain Morgan Original Spiced|rum|35|=215|b|captain morgan
Contessa|rum|42.8|0|b|
Hercules XXX|rum|42.8|0|b|hercules
Havana Club 3|rum|40|0|b|havana club
The Kraken|rum|47|=270|b|kraken
Vodka|vodka|40|0|t|vodka,voddy
Flavoured vodka|vodka|37.5|=215|t|flavoured vodka,flavored vodka,green apple vodka,orange vodka
Smirnoff No.21|vodka|40|0|b|smirnoff
Magic Moments|vodka|42.8|0|b|mm,magic moments
Absolut|vodka|40|0|b|
Grey Goose|vodka|40|0|b|
Romanov|vodka|42.8|0|b|
White Mischief|vodka|42.8|0|b|
Belvedere|vodka|40|0|b|
Ketel One|vodka|40|0|b|
Gin|gin|40|0|t|gin,london dry
Bombay Sapphire|gin|40|0|b|bombay
Gordon's|gin|37.5|0|b|gordons
Tanqueray|gin|43.1|0|b|
Hendrick's|gin|41.4|0|b|hendricks
Beefeater|gin|40|0|b|
Monkey 47|gin|47|0|b|
Roku|gin|43|0|b|
Greater Than|gin|42.8|0|b|
Stranger & Sons|gin|42.8|0|b|stranger and sons
Jaisalmer|gin|43|0|b|
Hapusa|gin|43|0|b|
Samsara|gin|42.8|0|b|
Blue Riband|gin|42.8|0|b|
Brandy|brandy|42.8|0|t|brandy,cognac
Cognac|brandy|40|0|t|
Mansion House|brandy|42.8|0|b|mansion
Honey Bee|brandy|42.8|0|b|honeybee
Morpheus|brandy|42.8|0|b|
Old Admiral|brandy|42.8|0|b|
McDowell's No.1 Brandy|brandy|42.8|0|b|mcdowells brandy
Hennessy VS|brandy|40|0|b|hennessy
Rémy Martin VSOP|brandy|40|0|b|remy martin
Martell VS|brandy|40|0|b|martell
Tequila|tequila|40|0|t|tequila,shot
Mezcal|tequila|40|0|t|mezcal
Jose Cuervo Especial|tequila|38|0|b|jose cuervo,cuervo
Patrón Silver|tequila|40|0|b|patron
Don Julio Blanco|tequila|40|0|b|don julio
Camino Real|tequila|40|0|b|
Baileys Irish Cream|liqueur|17|=327|b|baileys
Kahlúa|liqueur|16|=300|b|kahlua
Jägermeister|liqueur|35|=250|b|jager,jagermeister,jäger
Cointreau|liqueur|40|=315|b|triple sec
Malibu|liqueur|21|=215|b|
Disaronno Amaretto|liqueur|28|=309|b|amaretto
Cider|cider|4.5|=47|t|cider,apple cider
Strongbow|cider|5|=47|b|
Magners|cider|4.5|=47|b|
Hard seltzer|cider|5|=28|t|seltzer,hard seltzer
White Claw|cider|5|=28|b|
Bacardi Breezer|cider|4.8|=65|b|breezer
Cashew feni|indian|42.8|0|t|feni,kaju feni,cajulo
Coconut feni|indian|42|0|t|madd feni,coconut feni
Mahua|indian|40|0|t|mahua,mohua,mahuwa
Toddy (palm wine)|indian|6|=40|t|toddy,kallu,tadi,neera fermented
Arrack|indian|40|0|t|arrack,arak,saarayam
Desi daru (country liquor)|indian|30|0|t|desi,desi daru,country liquor,tharra,santra,narangi,tango
Handia (rice beer)|indian|4|=40|t|handia,hadia,rice beer,chhang,apong,zutho,lugdi
Sake|asian|15|=134|t|sake,nihonshu
Soju|asian|16.5|=108|t|soju,chamisul,jinro
Makgeolli|asian|6|=50|t|makgeolli
Baijiu|asian|53|=300|t|baijiu,moutai
Traditional mead|mead|12|=120|t|mead,honey wine
Session mead|mead|6|=60|t|session mead,hydromel
`;

// name | ml | alcohol g | kcal | aliases (a typical bar serving)
const COCKTAILS = `
Mojito|250|14|200|mojito
Margarita|150|18|270|margarita
Long Island Iced Tea|300|28|330|liit,long island
Piña colada|300|14|490|pina colada
Cosmopolitan|120|15|210|cosmo
Gin & tonic|250|14|170|gt,gin tonic
Whisky & cola|250|14|200|whisky coke
Rum & cola|250|14|190|rum coke,cuba libre
Screwdriver|250|14|200|vodka orange
Bloody Mary|250|14|160|bloody mary
Old Fashioned|100|20|180|old fashioned
Negroni|90|19|200|negroni
Martini (dry)|90|22|180|martini
Aperol Spritz|200|11|150|spritz,aperol
Sangria|200|12|200|sangria
Espresso martini|120|16|230|espresso martini
Daiquiri|120|16|190|daiquiri
Whisky sour|120|16|200|whisky sour,whiskey sour
`;

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

export const DRINKS: Drink[] = [
  ...ROWS.trim().split("\n").map((l) => {
    const [name, kind, abv, carbs, bt, aliases = ""] = l.split("|");
    const kcal100 = carbs.startsWith("=") ? Number(carbs.slice(1)) : energy(Number(abv), Number(carbs));
    return { id: slug(name), name, kind: kind as DrinkKind, abv: Number(abv), kcal100, brand: bt === "b", aliases: aliases ? aliases.split(",") : [] };
  }),
  ...COCKTAILS.trim().split("\n").map((l) => {
    const [name, ml, grams, kcal, aliases = ""] = l.split("|");
    const v = Number(ml);
    return { id: slug(name), name, kind: "cocktail" as const, abv: Math.round((Number(grams) / ETHANOL / v) * 1000) / 10, kcal100: Math.round((Number(kcal) / v) * 100), brand: false, aliases: aliases.split(","), serveMl: v };
  }),
];
export const DRINK_BY_ID = new Map(DRINKS.map((d) => [d.id, d]));

/** The measures a drink comes in (a cocktail: one glass). */
export function servingsFor(d: Drink): Serving[] {
  return d.kind === "cocktail" ? [{ key: "glass", label: `Glass (${d.serveMl} ml)`, ml: d.serveMl! }] : SERVINGS[d.kind];
}

export type DrinkAmount = { ml: number; abv: number; kcal100: number; mixer?: MixerKey; count?: number };
/** Alcohol in grams, standard drinks (10 g each, as in India), and empty kcal (with the mixer's sugar). */
export function drinkTotals({ ml, abv, kcal100, mixer = "none", count = 1 }: DrinkAmount) {
  const m = MIXERS.find((x) => x.key === mixer) ?? MIXERS[0];
  const alcoholG = Math.round(ml * count * (abv / 100) * ETHANOL * 10) / 10;
  const kcal = Math.round((ml * kcal100) / 100 * count + (m.ml * m.kcal100) / 100 * count);
  return { alcoholG, standardDrinks: Math.round((alcoholG / 10) * 10) / 10, kcal, totalMl: Math.round(ml * count) };
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/** kcal per 100 ml of a drink not in the list, from its strength (no sugar counted). */
export const kcalForAbv = (abv: number) => energy(abv, 0);

/** Search by brand, type or nickname; brands first when the words name one. */
export function searchDrinks(q: string, kind: DrinkKind | null = null): Drink[] {
  const words = norm(q).split(" ").filter(Boolean);
  return DRINKS.filter((d) => (!kind || d.kind === kind) && words.every((w) => norm([d.name, ...d.aliases, KIND_LABEL[d.kind]].join(" ")).split(" ").some((x) => x.startsWith(w))))
    .sort((a, b) => Number(!words.length ? a.brand : b.brand) - Number(!words.length ? b.brand : a.brand));
}

/**
 * The drink a food entry describes ("2 Kingfisher Strong", "large peg old monk", "glass of red wine"), for counting
 * drinks logged in Food. Longest name or alias that appears in the text wins; null when it isn't a drink.
 */
export function drinkInText(text: string): Drink | null {
  const t = ` ${norm(text)} `;
  let best: { d: Drink; len: number } | null = null;
  for (const d of DRINKS) {
    for (const k of [d.name, ...d.aliases]) {
      const n = norm(k);
      if (n.length < 2 || !t.includes(` ${n} `)) continue;
      if (!best || n.length > best.len) best = { d, len: n.length };
    }
  }
  return best?.d ?? null;
}

/** Alcohol in a food entry, from its calories and the drink it names (alcohol is a fixed share of a drink's energy). */
export function alcoholFromCalories(drink: Drink, kcal: number): number {
  if (!drink.kcal100) return 0;
  const gPer100 = drink.abv * ETHANOL;
  return Math.round((kcal / drink.kcal100) * gPer100 * 10) / 10;
}
