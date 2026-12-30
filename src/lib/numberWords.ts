import { readKanjiFor } from "@/lib/jaKanji";
import { hasJapanese, norm, romajiToKana } from "@/lib/textNorm";

/*
 * Speech engines write numbers as digits: "It's four forty-five" comes back as "It's 4:45". `spellOut` turns the digits
 * back into words, so they can be compared with a line of the course. Digits can be read in several ways ("half past
 * four", "four thirty"), so it takes the reading that is in the expected line. When none is, the digits stay as they
 * are and count as the wrong words they are: a wrong number is never accepted.
 *
 */

type Lang = {
  /** 0 to 999,999, in every form that can be said ("un", "una", "uno"). */
  number: (n: number) => string[];
  /** "first", "1st": every form. */
  ordinal: (n: number) => string[];
  /** A time on the clock, hours from 0 to 24. `loose`: 19:30 can also be half past seven. Not for "19 h", which is only written when it was said. */
  time: (h: number, m: number, loose: boolean) => string[];
  /** The same in digits, for an answer the learner makes up. The likeliest first. */
  clock: (h: number, m: number) => string[];
  /** Between the euros and the cents. */
  and: string[];
  point: string[];
  units: Record<string, string[]>;
  half: string[];
  cents: string[];
  /** "2 €/kg": two euros *a* kilo. */
  per: string[];
  /** "9-5": nine *to* five. */
  to: string[];
  /** "8 a. m." and "8 p. m." */
  halves: { a: string[]; p: string[] };
};

const cross = (...parts: string[][]) => parts.reduce((all, part) => all.flatMap((a) => part.map((b) => `${a} ${b}`.trim())), [""]);
const w = (s: string) => s.split(" ");
/** 1 to 99, and nothing else that a number in a text can come out as. */
const countable = (n: number, most = 99) => Number.isInteger(n) && n >= 1 && n <= most;
const NO_HALVES = { a: [], p: [] };
const next = (h: number) => (h % 12) + 1;
/** The hour as written, and as it is said on a clock with twelve hours. */
const hours = (h: number, loose: boolean) => (loose ? [...new Set([h, h % 12 || 12])] : [h]);
/** Endings on one stem: forms("prim", "o a") is primo, prima. */
const forms = (stem: string, ends: string) => w(ends).map((e) => stem + (e === "-" ? "" : e));

/** Thousands, for a language that says "two thousand three hundred". `one`: what 1000 is without a number before it. */
const big = (below: (n: number) => string[], thousand: string, one: string[], join: string[] = [""]) => {
  const all = (n: number): string[] => {
    if (n < 1000) return below(n);
    const t = Math.floor(n / 1000), rest = n % 1000, head = t === 1 ? one : cross(below(t), [thousand]);
    return rest ? cross(head, join, below(rest)) : head;
  };
  return all;
};

/* ---------- Spanish ---------- */
const esLow = w("cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve");
const esTens = w("- - - treinta cuarenta cincuenta sesenta setenta ochenta noventa");
const esHundreds = w("- ciento doscient trescient cuatrocient quinient seiscient setecient ochocient novecient");
const esBelow = (n: number): string[] => {
  if (n === 1) return w("un una uno");
  if (n === 21) return w("veintiún veintiuna veintiuno");
  if (n < 30) return [esLow[n]];
  if (n < 100) return n % 10 ? cross([esTens[Math.floor(n / 10)]], ["y"], esBelow(n % 10)) : [esTens[n / 10]];
  if (n === 100) return ["cien"];
  const h = Math.floor(n / 100), head = h === 1 ? ["ciento"] : [`${esHundreds[h]}os`, `${esHundreds[h]}as`];
  return n % 100 ? cross(head, esBelow(n % 100)) : head;
};
const esNumber = big(esBelow, "mil", ["mil"]);
const es: Lang = {
  number: esNumber,
  ordinal: (n) => (countable(n, 10) ? [[], ["primero", "primera", "primer"], forms("segund", "o a"), ["tercero", "tercera", "tercer"], forms("cuart", "o a"), forms("quint", "o a"), forms("sext", "o a"), forms("séptim", "o a"), forms("octav", "o a"), forms("noven", "o a"), forms("décim", "o a")][n] : []),
  time: (h, m, loose) => {
    const at = hours(h, loose).flatMap(esNumber), to = esNumber(next(h));
    if (!m) return [...at, ...cross(at, ["en punto", "horas"])];
    return [...cross(at, ["y", "", "horas", "horas y"], [...esNumber(m), ...(m === 30 ? ["media"] : m === 15 ? ["cuarto"] : [])]), ...(m > 30 ? cross(to, ["menos"], [...esNumber(60 - m), ...(m === 45 ? ["cuarto"] : [])]) : [])];
  },
  and: ["", "con", "y"], point: ["coma", "punto", "con"], half: ["medio", "media"],
  units: { "€": ["euro", "euros"], $: ["dólar", "dólares", "peso", "pesos"], "£": ["libra", "libras"], "%": ["por ciento"], kg: ["kilo", "kilos"], g: ["gramo", "gramos"], km: ["kilómetro", "kilómetros"], m: ["metro", "metros"], cm: ["centímetros"], l: ["litro", "litros"], h: ["hora", "horas"], min: ["minuto", "minutos"], "°": ["grado", "grados"], x: ["vez", "veces"], "¢": ["céntimo", "céntimos", "centavos"] },
  cents: ["céntimo", "céntimos", "centavos"], per: ["el", "la", "por", "al", "a la"], to: ["a"], halves: { a: ["de la mañana", "por la mañana"], p: ["de la tarde", "por la tarde", "de la noche", "por la noche"] },
  clock: (h, m) => (m ? [`${h} y ${m === 30 ? "media" : m === 15 ? "cuarto" : m}`, `${h} y ${m}`, `${h} ${m}`] : [`${h}`, `${h} horas`]),
};

/* ---------- French ---------- */
const frLow = w("zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf");
const frTens = w("- - vingt trente quarante cinquante soixante");
const frBelow = (n: number): string[] => {
  if (n === 1) return ["un", "une"];
  if (n < 20) return [frLow[n]];
  if (n < 70) { const t = frTens[Math.floor(n / 10)], u = n % 10; return !u ? [t] : u === 1 ? [`${t} et un`, `${t} et une`] : [`${t} ${frLow[u]}`]; }
  if (n < 80) return [n === 71 ? "soixante et onze" : `soixante ${frLow[n - 60]}`, ...(n === 70 ? ["septante"] : [])];
  if (n < 100) return n === 80 ? ["quatre-vingts", "quatre-vingt"] : n === 81 ? ["quatre-vingt-un", "quatre-vingt-une"] : [`quatre-vingt ${frLow[n - 80]}`];
  const h = Math.floor(n / 100), head = h === 1 ? ["cent"] : [`${frLow[h]} cent`, `${frLow[h]} cents`];
  return n % 100 ? cross(head, frBelow(n % 100)) : head;
};
const frNumber = big(frBelow, "mille", ["mille"]);
const frOrdinal = (n: number): string[] => {
  if (n === 1) return ["premier", "première"];
  if (!countable(n)) return [];
  const last = frBelow(n)[0].replace(/vingts$/, "vingt");
  return [last.replace(/f$/, "v").replace(/cinq$/, "cinqu").replace(/e$/, "") + "ième", ...(n === 2 ? ["second", "seconde"] : [])];
};
const fr: Lang = {
  number: frNumber, ordinal: frOrdinal,
  time: (h, m, loose) => {
    const say = (x: number) => [...cross(x === 1 || x === 21 ? [frBelow(x)[1]] : frBelow(x), ["heure", "heures"]), ...(x === 12 ? ["midi"] : x === 0 || x === 24 ? ["minuit"] : [])];
    const at = hours(h, loose).flatMap(say), to = [...say(next(h)), ...(h === 23 ? ["minuit"] : [])];
    if (!m) return at;
    return [...cross(at, [...frNumber(m), ...(m === 30 ? ["et demie", "et demi"] : m === 15 ? ["et quart"] : [])]), ...(m > 30 ? cross(to, ["moins"], [...frNumber(60 - m), ...(m === 45 ? ["le quart", "quart"] : [])]) : [])];
  },
  and: ["", "et"], point: ["virgule"], half: ["demi", "demie", "et demi", "et demie"],
  units: { "€": ["euro", "euros"], $: ["dollar", "dollars"], "£": ["livre", "livres"], "%": ["pour cent"], kg: ["kilo", "kilos"], g: ["gramme", "grammes"], km: ["kilomètre", "kilomètres"], m: ["mètre", "mètres"], cm: ["centimètres"], l: ["litre", "litres"], h: ["heure", "heures"], min: ["minute", "minutes"], "°": ["degré", "degrés"], x: ["fois"], "¢": ["centime", "centimes"] },
  cents: ["centime", "centimes"], per: ["le", "la", "par", "l"], to: ["a"], halves: NO_HALVES,
  clock: (h, m) => { const at = `${h} ${h === 1 ? "heure" : "heures"}`; return m ? [`${at} ${m === 30 ? "et demie" : m === 15 ? "et quart" : m}`, `${at} ${m}`] : [at]; },
};

/* ---------- Italian ---------- */
const itLow = w("zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove");
const itTens = w("- - venti trenta quaranta cinquanta sessanta settanta ottanta novanta");
const itBelow = (n: number): string[] => {
  if (n === 1) return ["un", "uno", "una", "un'"];
  if (n < 20) return [itLow[n]];
  if (n < 100) { const t = itTens[Math.floor(n / 10)], u = n % 10; return !u ? [t, `${t.slice(0, -1)}'`] : u === 1 || u === 8 ? [t.slice(0, -1) + itLow[u], ...(u === 1 ? [`${t.slice(0, -1)}un`] : [])] : [t + (u === 3 ? "tré" : itLow[u])]; }
  const h = Math.floor(n / 100), head = h === 1 ? "cento" : `${itLow[h]}cento`;
  return n % 100 ? itBelow(n % 100).flatMap((r) => [`${head}${r}`, `${head} ${r}`, ...(r.startsWith("ott") ? [head.slice(0, -1) + r] : [])]) : [head];
};
const itNumber = (n: number): string[] => {
  if (n < 1000) return itBelow(n);
  const t = Math.floor(n / 1000), head = t === 1 ? ["mille"] : itBelow(t).flatMap((x) => [`${x}mila`, `${x} mila`]), rest = n % 1000;
  return rest ? head.flatMap((a) => itBelow(rest).flatMap((b) => [a + b, `${a} ${b}`, `${a} e ${b}`])) : head;
};
const it: Lang = {
  number: itNumber,
  ordinal: (n) => (!countable(n, 10) ? [] : forms(w("prim second terz quart quint sest settim ottav non decim")[n - 1], "o a i e")),
  time: (h, m, loose) => {
    const say = (x: number) => [...itBelow(x), ...(x === 12 ? ["mezzogiorno"] : x === 0 || x === 24 ? ["mezzanotte"] : [])];
    const at = hours(h, loose).flatMap(say), to = [...say(next(h)), ...(h === 23 ? ["mezzanotte"] : [])];
    if (!m) return [...at, ...cross(at, ["in punto", "ore"])];
    return [...cross(at, ["e", ""], [...itBelow(m), ...(m === 30 ? ["mezza", "mezzo"] : m === 15 ? ["un quarto", "quarto"] : m === 45 ? ["tre quarti"] : [])]), ...(m > 30 ? cross(to, ["meno"], [...itBelow(60 - m), ...(m === 45 ? ["un quarto"] : [])]) : [])];
  },
  and: ["e", ""], point: ["virgola"], half: ["mezzo", "mezza"],
  units: { "€": ["euro"], $: ["dollaro", "dollari"], "£": ["sterlina", "sterline"], "%": ["per cento", "percento"], kg: ["chilo", "chili"], g: ["grammo", "grammi"], km: ["chilometro", "chilometri"], m: ["metro", "metri"], cm: ["centimetri"], l: ["litro", "litri"], h: ["ora", "ore"], min: ["minuto", "minuti"], "°": ["grado", "gradi"], x: ["volta", "volte"], "¢": ["centesimo", "centesimi"] },
  cents: ["centesimo", "centesimi"], per: ["al", "alla", "all", "a"], to: ["a", "alle"], halves: NO_HALVES,
  clock: (h, m) => (m ? [`${h} e ${m === 30 ? "mezza" : m === 15 ? "un quarto" : m}`, `${h} e ${m}`, `${h} ${m}`] : [`${h}`]),
};

/* ---------- German ---------- */
const deLow = w("null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn");
const deTens = w("- - zwanzig dreißig vierzig fünfzig sechzig siebzig achtzig neunzig");
/** `inside`: before another part, where 1 is "ein". */
const deBelow = (n: number, inside = false): string[] => {
  if (n === 1) return inside ? ["ein"] : w("eins ein eine einen einem einer eines");
  if (n === 2 && !inside) return ["zwei", "zwo"];
  if (n < 20) return [deLow[n]];
  if (n < 100) { const u = n % 10, t = deTens[Math.floor(n / 10)]; return u ? [`${deBelow(u, true)[0]}und${t}`] : [t]; }
  const h = Math.floor(n / 100), rest = n % 100, heads = [`${deBelow(h, true)[0]}hundert`, ...(h === 1 ? ["hundert"] : [])];
  return rest ? heads.flatMap((a) => deBelow(rest).flatMap((b) => [a + b, `${a}und${b}`])) : heads;
};
const deNumber = (n: number): string[] => {
  if (n < 1000) return deBelow(n);
  const t = Math.floor(n / 1000), rest = n % 1000, heads = [`${deBelow(t, true)[0]}tausend`, ...(t === 1 ? ["tausend"] : [])];
  const year = n >= 1100 && n < 2000 ? deBelow(rest % 100 || 0).map((r) => `${deLow[Math.floor(n / 100)]}hundert${rest % 100 ? r : ""}`) : [];
  return [...(rest ? heads.flatMap((a) => deBelow(rest).flatMap((b) => [a + b, `${a}und${b}`])) : heads), ...year];
};
const deOrdinal = (n: number): string[] => {
  if (!countable(n)) return [];
  const stem = n === 1 ? "erst" : n === 3 ? "dritt" : n === 7 ? "siebt" : n === 8 ? "acht" : n < 20 ? `${deLow[n]}t` : `${deBelow(n)[0]}st`;
  return forms(stem, "e en er es em");
};
const de: Lang = {
  number: deNumber, ordinal: deOrdinal,
  time: (h, m, loose) => {
    const bare = hours(h, loose).flatMap((x) => deBelow(x).slice(0, x === 1 ? 1 : undefined)), clock = cross(hours(h, loose).flatMap((x) => (x === 1 ? ["ein"] : deBelow(x))), ["Uhr"]), to = [deBelow(next(h))[0]];
    const noon = h === 12 ? ["Mittag"] : h === 0 || h === 24 ? ["Mitternacht"] : [];
    if (!m) return [...clock, ...bare, ...noon];
    const min = m === 1 ? ["eins", "eine"] : [deNumber(m)[0]], minutes = (x: number) => [...(x % 5 ? [] : [deBelow(x)[0]]), `${deBelow(x)[0]} Minuten`];
    return [...cross(clock, ["", "und"], min), ...cross(bare, min), ...(m === 30 ? cross(["halb"], to) : []), ...(m === 15 ? [...cross(["Viertel nach"], bare), ...cross(["viertel"], to)] : m === 45 ? [...cross(["Viertel vor"], to), ...cross(["drei viertel", "dreiviertel"], to)] : []),
      ...(m < 30 ? cross(minutes(m), ["nach"], bare) : cross(minutes(60 - m), ["vor"], to)), ...(m > 20 && m < 30 ? cross(minutes(30 - m), ["vor halb"], to) : m > 30 && m < 40 ? cross(minutes(m - 30), ["nach halb"], to) : [])];
  },
  and: ["", "und"], point: ["Komma"], half: ["halb", "halbe", "halbes", "halben", "halber", "ein halbes", "einhalb"],
  units: { "€": ["Euro"], $: ["Dollar"], "£": ["Pfund"], "%": ["Prozent"], kg: ["Kilo", "Kilogramm"], g: ["Gramm"], km: ["Kilometer"], m: ["Meter"], cm: ["Zentimeter"], l: ["Liter"], h: ["Uhr", "Stunde", "Stunden"], min: ["Minute", "Minuten"], "°": ["Grad"], x: ["Mal", "mal"], "¢": ["Cent"] },
  cents: ["Cent"], per: ["das", "der", "die", "pro", "am", "im", "in der"], to: ["bis"], halves: NO_HALVES,
  clock: (h, m) => (m ? [...(m === 30 ? [`halb ${next(h)}`] : []), `${h} Uhr ${m}`, `${h} ${m}`] : [`${h} Uhr`, `${h}`]),
};

/* ---------- Portuguese, of Brazil and of Portugal ---------- */
const ptLow: string[][] = [["zero"], ["um", "uma"], ["dois", "duas"], ["três"], ["quatro"], ["cinco"], ["seis"], ["sete"], ["oito"], ["nove"], ["dez"], ["onze"], ["doze"], ["treze"], ["catorze", "quatorze"], ["quinze"], ["dezesseis", "dezasseis"], ["dezessete", "dezassete"], ["dezoito"], ["dezenove", "dezanove"]];
const ptTens = w("- - vinte trinta quarenta cinquenta sessenta setenta oitenta noventa");
const ptHundreds = w("- cento duzent trezent quatrocent quinhent seiscent setecent oitocent novecent");
const ptBelow = (n: number): string[] => {
  if (n < 20) return ptLow[n];
  if (n < 100) return n % 10 ? cross([ptTens[Math.floor(n / 10)]], ["e"], ptLow[n % 10]) : [ptTens[n / 10]];
  if (n === 100) return ["cem"];
  const h = Math.floor(n / 100), head = h === 1 ? ["cento"] : [`${ptHundreds[h]}os`, `${ptHundreds[h]}as`];
  return n % 100 ? cross(head, ["e"], ptBelow(n % 100)) : head;
};
const ptNumber = big(ptBelow, "mil", ["mil"], ["e", ""]);
const pt: Lang = {
  number: ptNumber,
  ordinal: (n) => (!countable(n, 10) ? [] : forms(w("primeir segund terceir quart quint sext sétim oitav non décim")[n - 1], "o a")),
  time: (h, m, loose) => {
    const say = (x: number) => [...ptBelow(x), ...(x === 12 ? ["meio-dia"] : x === 0 || x === 24 ? ["meia-noite"] : [])];
    const at = hours(h, loose).flatMap(say), to = [...say(next(h)), ...(h === 23 ? ["meia-noite"] : [])];
    if (!m) return [...at, ...cross(at, ["em ponto", "hora", "horas"])];
    const late = [...ptBelow(60 - m), ...(m === 45 ? ["um quarto", "quarto"] : [])];
    return [...cross(at, ["e", "", "horas e", "hora e"], [...ptBelow(m), ...(m === 30 ? ["meia"] : m === 15 ? ["um quarto", "quarto"] : [])]), ...(m > 30 ? [...cross(late, ["para as", "para a", "para o", "para"], to), ...cross(to, ["menos"], late)] : [])];
  },
  and: ["e", ""], point: ["vírgula", "ponto"], half: ["meio", "meia"],
  units: { "€": ["euro", "euros"], $: ["dólar", "dólares"], R$: ["real", "reais"], "£": ["libra", "libras"], "%": ["por cento"], kg: ["quilo", "quilos"], g: ["grama", "gramas"], km: ["quilômetro", "quilômetros"], m: ["metro", "metros"], cm: ["centímetros"], l: ["litro", "litros"], h: ["hora", "horas"], min: ["minuto", "minutos"], "°": ["grau", "graus"], x: ["vez", "vezes"], "¢": ["cêntimo", "cêntimos", "centavos"] },
  cents: ["cêntimo", "cêntimos", "centavos"], per: ["o", "a", "por", "ao"], to: ["a", "as", "ate"], halves: { a: ["da manhã"], p: ["da tarde", "da noite"] },
  clock: (h, m) => (m ? [`${h} e ${m === 30 ? "meia" : m}`, `${h} e ${m}`, `${h} ${m}`] : [`${h}`, `${h} horas`]),
};

/* ---------- English ---------- */
const enLow = w("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen");
const enTens = w("- - twenty thirty forty fifty sixty seventy eighty ninety");
const enBelow = (n: number): string[] => {
  if (n < 20) return [enLow[n]];
  if (n < 100) return [n % 10 ? `${enTens[Math.floor(n / 10)]} ${enLow[n % 10]}` : enTens[n / 10]];
  const h = Math.floor(n / 100), rest = n % 100, heads = [`${enLow[h]} hundred`, ...(h === 1 ? ["a hundred"] : [])];
  return rest ? [...cross(heads, ["", "and"], enBelow(rest)), ...(rest > 9 ? cross([enLow[h]], enBelow(rest)) : [])] : heads;
};
const enThousands = big(enBelow, "thousand", ["one thousand", "a thousand"], ["", "and"]);
const enNumber = (n: number): string[] => {
  const rest = n % 100, head = Math.floor(n / 100);
  const year = n >= 1100 && n < 10000 && head % 10 ? cross(enBelow(head), rest ? (rest < 10 ? [`oh ${enLow[rest]}`, `hundred and ${enLow[rest]}`] : enBelow(rest)) : ["hundred"]) : [];
  return [...enThousands(n), ...year];
};
const enOrdinal = (n: number): string[] => {
  if (!countable(n)) return [];
  const last = enBelow(n)[0], odd: Record<string, string> = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
  return [last.replace(/[a-z]+$/, (x) => odd[x] ?? (x.endsWith("y") ? `${x.slice(0, -1)}ieth` : `${x}th`))];
};
const en: Lang = {
  number: enNumber, ordinal: enOrdinal,
  time: (h, m, loose) => {
    const say = (x: number) => [...enBelow(x), ...(x === 12 ? ["noon", "midday"] : x === 0 || x === 24 ? ["midnight"] : [])], at = hours(h, loose).flatMap(say), to = say(next(h));
    if (!m) return [...at, ...cross(at, ["o'clock"]), ...cross(at, ["hundred hours"])];
    // "Nine to five" is a day's work, not 4:51: other minutes than these are said with the word.
    const parts = (x: number) => (x === 15 ? ["quarter", "a quarter", "fifteen"] : [...(x % 5 ? [] : enBelow(x)), ...cross(enBelow(x), ["minutes", "minute"])]);
    return [...cross(at, m < 10 ? [`oh ${enLow[m]}`, `o ${enLow[m]}`, enLow[m]] : enBelow(m)), ...(m === 30 ? cross(["half past", "half"], at) : m < 30 ? cross(parts(m), ["past", "after"], at) : cross(parts(60 - m), ["to", "before", "till"], to))];
  },
  and: ["", "and"], point: ["point"], half: ["half", "a half", "half a", "one half"],
  units: { "€": ["euro", "euros"], $: ["dollar", "dollars"], "£": ["pound", "pounds"], "%": ["percent"], kg: ["kilo", "kilos", "kilogram", "kilograms"], g: ["gram", "grams"], km: ["kilometer", "kilometers"], m: ["meter", "meters"], cm: ["centimeters"], l: ["liter", "liters"], h: ["hour", "hours"], min: ["minute", "minutes"], "°": ["degree", "degrees"], x: ["time", "times"], "¢": ["cent", "cents"] },
  cents: ["cent", "cents"], per: ["a", "per", "an"], to: ["to"], halves: { a: ["in the morning"], p: ["in the afternoon", "in the evening", "at night"] },
  clock: (h, m) => (m ? [`${h} ${m}`, ...(m === 30 ? [`half past ${h}`] : [])] : [`${h}`, `${h} o'clock`]),
};

const LANGS: Lang[] = [es, fr, it, de, pt, en];
const BY_ID: Record<string, Lang | undefined> = { es, fr, it, de, pt, en };

/* ---------- Japanese: a number and what it counts are one word, and the sound between them changes ---------- */
const jaDigits = w("ゼロ いち に さん よん ご ろく なな はち きゅう");
const jaNumber = (n: number): string[] => {
  if (n === 0) return ["ゼロ", "れい"];
  if (n >= 10000) { const rest = n % 10000; return jaNumber(Math.floor(n / 10000)).flatMap((a) => (rest ? jaNumber(rest) : [""]).map((b) => `${a}まん${b}`)); }
  let head = "";
  const th = Math.floor(n / 1000), hu = Math.floor(n / 100) % 10, te = Math.floor(n / 10) % 10, u = n % 10;
  if (th) head += th === 1 ? "せん" : th === 3 ? "さんぜん" : th === 8 ? "はっせん" : `${jaDigits[th]}せん`;
  if (hu) head += hu === 1 ? "ひゃく" : hu === 3 ? "さんびゃく" : hu === 6 ? "ろっぴゃく" : hu === 8 ? "はっぴゃく" : `${jaDigits[hu]}ひゃく`;
  if (te) head += te === 1 ? "じゅう" : `${jaDigits[te]}じゅう`;
  return u ? [jaDigits[u], ...(u === 4 ? ["し"] : u === 7 ? ["しち"] : u === 9 ? ["く"] : [])].map((x) => head + x) : [head];
};
/** Before k, s, t, h and p some numbers end in a small っ: いっこ, ろっぽん, じゅっぷん. `soft`: the numbers that do. */
const tight = (n: number, soft: string) => jaNumber(n).flatMap((r) => {
  const cut: [string, string][] = [["いち", "いっ"], ["ろく", "ろっ"], ["はち", "はっ"], ["じゅう", "じゅっ"], ["じゅう", "じっ"], ["ひゃく", "ひゃっ"]];
  return cut.filter(([a]) => soft.includes(a) && r.endsWith(a)).map(([a, b]) => r.slice(0, -a.length) + b);
});
const K = "いち ろく はち じゅう ひゃく", S = "いち はち じゅう";
const plain = (counter: string) => (n: number) => jaNumber(n).map((r) => r + counter);
/** Counters that begin with k, s or t. */
const doubled = (counter: string, soft: string, three?: string) => (n: number) => [...tight(n, soft).map((r) => r + counter), ...plain(counter)(n), ...(three && n % 10 === 3 ? jaNumber(n).map((r) => r + three) : [])];
/** Counters that begin with h: いっぽん, さんぼん, よんほん. */
const hardened = (h: string, b: string, p: string) => (n: number) => [...tight(n, K).map((r) => r + p), ...(n % 10 === 3 || n % 1000 === 0 ? jaNumber(n).map((r) => r + b) : []), ...plain(h)(n), ...plain(p)(n)];
const jaThings = w("- ひとつ ふたつ みっつ よっつ いつつ むっつ ななつ やっつ ここのつ とお");
const jaDays: Record<number, string> = { 1: "ついたち", 2: "ふつか", 3: "みっか", 4: "よっか", 5: "いつか", 6: "むいか", 7: "なのか", 8: "ようか", 9: "ここのか", 10: "とおか", 14: "じゅうよっか", 20: "はつか", 24: "にじゅうよっか" };
const jaHours = (n: number) => jaNumber(n).filter((r) => !/(よん|なな|きゅう)$/.test(r) || n > 24).concat(n % 10 === 4 && n < 25 ? jaNumber(n).filter((r) => r.endsWith("よん")).map((r) => r.slice(0, -1)) : []).concat(n % 10 === 7 ? jaNumber(n).filter((r) => r.endsWith("なな")) : []);
const jaMinutes = hardened("ふん", "ぷん", "ぷん");
const COUNTERS: Record<string, (n: number) => string[]> = {
  つ: (n) => (jaThings[n] && n ? [jaThings[n]] : []),
  人: (n) => [...(n === 1 ? ["ひとり"] : n === 2 ? ["ふたり"] : n % 10 === 4 ? jaNumber(n).filter((r) => r.endsWith("よん")).map((r) => `${r.slice(0, -1)}にん`) : []), ...plain("にん")(n)],
  時間: (n) => jaHours(n).map((r) => `${r}じかん`), 時半: (n) => jaHours(n).map((r) => `${r}じはん`), 時: (n) => jaHours(n).map((r) => `${r}じ`),
  分: jaMinutes, 分間: (n) => jaMinutes(n).map((r) => `${r}かん`), 秒: plain("びょう"),
  円: (n) => [...plain("えん")(n), ...(n % 10 === 4 ? jaNumber(n).filter((r) => r.endsWith("よん")).map((r) => `${r.slice(0, -1)}えん`) : [])],
  日: (n) => [...(jaDays[n] ? [jaDays[n]] : []), ...plain("にち")(n)], 日間: (n) => [...(jaDays[n] ? [`${jaDays[n]}かん`] : []), ...plain("にちかん")(n)],
  月: plain("がつ"), か月: doubled("かげつ", K), ヶ月: doubled("かげつ", K), カ月: doubled("かげつ", K), ケ月: doubled("かげつ", K), ヵ月: doubled("かげつ", K), 箇月: doubled("かげつ", K), 週間: doubled("しゅうかん", S), 年: (n) => [...plain("ねん")(n), ...(n % 10 === 4 ? jaNumber(n).filter((r) => r.endsWith("よん")).map((r) => `${r.slice(0, -1)}ねん`) : [])], 年間: plain("ねんかん"),
  歳: (n) => [...(n === 20 ? ["はたち"] : []), ...doubled("さい", S)(n)], 才: (n) => [...(n === 20 ? ["はたち"] : []), ...doubled("さい", S)(n)], 本: hardened("ほん", "ぼん", "ぽん"), 杯: hardened("はい", "ばい", "ぱい"), 匹: hardened("ひき", "びき", "ぴき"),
  枚: plain("まい"), 個: doubled("こ", K), コ: doubled("こ", K), 回: doubled("かい", K), 階: doubled("かい", K, "がい"), 冊: doubled("さつ", S), 番: plain("ばん"), 番目: plain("ばんめ"), 番線: plain("ばんせん"), 号室: plain("ごうしつ"), 号: plain("ごう"), 度: plain("ど"), 名: plain("めい"), 名様: plain("めいさま"), 人前: plain("にんまえ"), 泊: hardened("はく", "ぱく", "ぱく"), 台: plain("だい"), 点: doubled("てん", S), 着: doubled("ちゃく", S), 足: doubled("そく", S, "ぞく"), 倍: plain("ばい"), キロ: doubled("きろ", K), グラム: plain("ぐらむ"), メートル: plain("めーとる"), ユーロ: plain("ゆーろ"), ドル: plain("どる"), パーセント: doubled("ぱーせんと", K), "%": doubled("ぱーせんと", K),
};
const COUNTER = Object.keys(COUNTERS).sort((a, b) => b.length - a.length).join("|");
const KANJI_DIGITS = "〇一二三四五六七八九";
/** "四十五", "二〇二六", "3,000" and "1万3000", as a number. */
function jaValue(written: string) {
  const s = written.replace(/,/g, "");
  if (!/[十百千万]/.test(s)) return Number([...s].map((c) => (KANJI_DIGITS.includes(c) ? KANJI_DIGITS.indexOf(c) : c)).join(""));
  let all = 0, part = 0, digit = 0;
  for (const c of s.match(/[0-9]+|./g) ?? []) {
    const d = /[0-9]/.test(c) ? Number(c) : KANJI_DIGITS.indexOf(c);
    if (d >= 0) digit = d;
    else if (c === "万") { all += (part + digit || 1) * 10000; part = digit = 0; } else { part += (digit || 1) * { 十: 10, 百: 100, 千: 1000 }[c as "十" | "百" | "千"]; digit = 0; }
  }
  return all + part + digit;
}
const JA_NUMBER = new RegExp(`((?:[0-9]+(?:,[0-9]{3})*|[〇一二三四五六七八九十百千万])+)\\s*(${COUNTER})?(半)?`, "g");

/* ---------- reading what was heard ---------- */
type Say = (l: Lang) => string[];
const words = (s: string) => norm(s).split(" ").filter(Boolean);
/** "1.500" is fifteen hundred: the marks between groups of three go. */
const valueOf = (s: string) => Number(s.replace(/\D/g, ""));
const whole = (l: Lang, s: string) => { const n = valueOf(s); return n < 1_000_000 ? l.number(n) : []; };

/**
 * A long run of digits, like a phone number: people say it in groups of one, two or three ("06 12 34", "five five five").
 * Finds groups that follow each other in the line, and gives back that part of the line. `loose`: nothing, or only a comma or a dot, stood between
 * the digits, so "20" and "8" can't be told from 208, and that split isn't made.
 */
function inGroups(l: Lang, run: string, line: string[], loose: boolean): string {
  const said = (part: string): string[][] => {
    const zeros = part.match(/^0*/)![0].length, rest = part.slice(zeros), zero = l === en ? ["zero", "oh", "o"] : l.number(0);
    return [part, ...cross(...Array.from({ length: zeros }, () => zero), rest ? [...l.number(+rest), ...(l === pt && rest === "6" ? ["meia"] : [])] : [""])].map(words);
  };
  const parts = new Map<string, string[][]>(), dead = new Set<string>();
  const of = (part: string) => parts.get(part) ?? (parts.set(part, said(part)), parts.get(part)!);
  const end = (i: number, at: number, before: string): number => {
    if (i === run.length) return at;
    const spot = `${i}:${at}:${before.length}`;
    if (dead.has(spot)) return -1;
    for (const size of [3, 2, 1]) {
      const part = run.slice(i, i + size);
      if (part.length < size || (loose && /^[2-9]0$/.test(before) && /^[1-9]$/.test(part))) continue;
      for (const ws of of(part)) if (ws.length && ws.every((x, k) => line[at + k] === x)) { const e = end(i + size, at + ws.length, part); if (e >= 0) return e; }
    }
    dead.add(spot);
    return -1;
  };
  for (let at = 0; at < line.length; at++) { const e = end(0, at, ""); if (e >= 0) return line.slice(at, e).join(" "); }
  return "";
}

const NUM = "\\d+(?:[.,]\\d{3})*", SPACED = "\\d{1,3}(?: \\d{3})+", SIGN = "R\\$|US\\$|[€$£]", EDGE = "(?![\\p{L}\\d'’])";
const UNIT = "€|\\$|£|¢|EUR|%|[°º](?:\\s?C)?|℃|kg|km|cm|mins?|mn|hrs?|g|m|l|h|x";
/** How a unit may be written, and its place in a language's list. */
const unitKey = (u: string) => ({ r$: "R$", us$: "$", eur: "€", "℃": "°", mins: "min", mn: "min", hr: "h", hrs: "h", c: "°" })[u.toLowerCase()] ?? (/^[°º]/.test(u) ? "°" : u.toLowerCase());
const unitsOf = (l: Lang, u: string) => l.units[unitKey(u)] ?? l.units[Object.keys(l.units).find((k) => l.units[k].some((x) => norm(x) === norm(u))) ?? ""];

const TIME = /(\d{1,2})(?:\s?(?:[:h]|Uhr|heures?)\s?|\s(?:y|e|et|und)\s)(\d{2})(?!\d)(?:\s?(?:h|Uhr|heures|horas|ore|o['’]clock)(?![\p{L}'’]))?/iuy;
const HOUR = /(\d{1,2})\s?(?:h|Uhr|heures?|horas?|o['’]clock)(?![\p{L}'’])/iuy;
const ORDINAL = /(\d{1,2})\s?(?:st|nd|rd|th|\.?(?:ers?|ère|re|ème|e|era?|ero|[ao]|[ºª°])|\.(?=\s*\p{L}))(?![\p{L}'’])/iuy;
const AMOUNT = new RegExp(`(${SIGN})?\\s?(${SPACED}|${NUM})(?:[.,](\\d{1,2}))?(?!\\d)(?:\\s?(${UNIT}|\\p{L}+)${EDGE})?`, "iuy");
/** 2€50 */
const SPLIT = /(\d+)\s?([€$£])\s?(\d{2})(?!\d)/uy;
const FRACTION = new RegExp(`(?:(\\d+)\\s)?(?:1/2|½)(?:\\s?(${UNIT}|\\p{L}+)${EDGE})?|(\\d+)½(?:\\s?(${UNIT}|\\p{L}+)${EDGE})?`, "iuy");
const PLAIN = new RegExp(`${SPACED}(?!\\d)|${NUM}(?!\\d)|\\d+`, "y");
/** At most 20 digits: longer is no phone number. */
const RUN = /\d+(?:[ .,\-–]{1,3}\d+){1,19}|\d{3,20}/y;

/** An amount: "$4.50", "3,20 €", "2 kg", "1.500". */
function amount(l: Lang, n: string, cents: string | undefined, unit: string | undefined, money: boolean): string[] {
  const units = unit ? unitsOf(l, unit) : [""], value = valueOf(n);
  if (!units) return [];
  const main = whole(l, n);
  // The digits themselves too: a line can be written with them ("800 Euro").
  if (cents === undefined) return cross(unit ? [...main, String(value)] : main, units);
  const two = cents.length === 2, small = l.number(+cents), tail = two ? small : [...small, ...l.number(+cents * 10)];
  const digitwise = cross(...[...cents].map((d) => l.number(+d))), five = cents === "5" || (cents === "50" && !!unit);
  // "20" and "5" would run together into another number, 25; in French so do "quatre" and "vingt-cinq".
  const runsOn = value % 10 === 0 && value > 0 && +cents < 10 || value % 100 === 0 && value > 0 || l === fr;
  return [
    ...(unit ? cross(main, units, l.and, tail) : []),
    ...cross(main, l.point, [...small, ...digitwise], units),
    ...(two && !runsOn ? cross(main, l.and, small, units) : []),
    ...(five ? [...cross(main, l.and, l.half, units), ...(unit ? cross(main, units, l.and, l.half) : [])] : []),
    ...(five && !value && unit ? cross(l.half, units) : []),
    ...(money && !value ? cross(tail, l.cents) : []),
    ...(+cents ? [] : cross(main, units)),
    ...((!unit || unitKey(unit) === "h") && two && value < 25 && +cents < 60 ? l.time(value, +cents, true) : []),
  ];
}

type Read = { length: number; said: string[][] };
/** Every reading of a piece of text, worked out once. */
const known = new Map<string, string[][]>();
function saidAs(l: Lang, shape: string, text: string, say: Say): string[][] {
  const key = `${LANGS.indexOf(l)}|${shape}|${text}`;
  let all = known.get(key);
  if (!all) {
    if (known.size > 3000) known.clear();
    known.set(key, (all = [...new Set(say(l).map(norm))].map((s) => s.split(" ").filter(Boolean)).filter((x) => x.length)));
  }
  return all;
}

/**
 * Every way to read the digits that begin at `at`, and the length of the time or amount they are part of: when nothing
 * fits that, its parts don't count on their own (the 08 of "7:08" isn't "eight").
 */
function readAt(l: Lang, text: string, at: number, line: string[]): { reads: Read[]; skip: number } {
  const reads: Read[] = [], find = (re: RegExp) => { re.lastIndex = at; return re.exec(text); };
  const add = (shape: string, m: RegExpMatchArray | null, say: (l: Lang) => string[]) => { if (m) reads.push({ length: m[0].length, said: saidAs(l, shape, m[0], say) }); };
  let skip = 0;
  const time = find(TIME);
  if (time && +time[1] < 25 && +time[2] < 60) { add("time", time, () => l.time(+time[1], +time[2], true)); if (/^\d+\s?[:h]/i.test(time[0])) skip = time[0].length; }
  const hour = find(HOUR);
  if (hour && +hour[1] < 25) add("hour", hour, () => l.time(+hour[1], 0, false));
  const nth = find(ORDINAL);
  if (nth) add("nth", nth, () => l.ordinal(+nth[1]));
  const half = find(FRACTION);
  if (half) { const n = half[1] ?? half[3], unit = half[2] ?? half[4], units = unit ? unitsOf(l, unit) : undefined; for (const u of units ? [units, [""]] : [[""]]) { const cut = u[0] ? half[0].length : half[0].match(/^.*?(?:1\/2|½)/)![0].length; reads.push({ length: cut, said: saidAs(l, `half${u[0]}`, half[0], () => (n ? [...cross(l.number(+n), l.and, l.half, u), ...cross(l.number(+n), u, l.and, l.half)] : cross(l.half, u))) }); } }
  const split = find(SPLIT);
  if (split) { add("amount", split, () => amount(l, split[1], split[3], split[2], true)); skip = Math.max(skip, split[0].length); }
  const sum = find(AMOUNT);
  if (sum) {
    const [all, sign, n, cents, after] = sum, unit = after && unitsOf(l, after) ? after : undefined, bare = all.length - (after && !unit ? all.length - all.lastIndexOf(after) : 0);
    const text2 = all.slice(0, bare).trimEnd();
    if (unit || sign) reads.push({ length: text2.length, said: saidAs(l, "amount", text2, () => amount(l, n, cents, unit ?? sign, /[€$£]|EUR/.test(unit ?? sign ?? ""))) });
    const start = all.indexOf(n), plain = cents === undefined ? n : all.slice(start, start + n.length + 1 + cents.length);
    if (cents !== undefined) { reads.push({ length: start + plain.length, said: saidAs(l, "decimal", plain, () => amount(l, n, cents, undefined, false)) }); skip = Math.max(skip, start + plain.length); }
    // A sign that fits nowhere ("€3 al chilo" for "tre al chilo") doesn't stop its number.
    else if (sign) reads.push({ length: start + n.length, said: saidAs(l, "plain", n, () => whole(l, n)) });
  }
  const plain = find(PLAIN);
  if (plain) add("plain", plain, () => [...whole(l, plain[0]), ...bareOrdinal(l, valueOf(plain[0]))]);
  const one = /\d+/y; one.lastIndex = at;
  const first = one.exec(text);
  if (first && first[0] !== plain?.[0]) add("plain", first, () => whole(l, first[0]));
  const run = find(RUN);
  if (run) { const found = inGroups(l, run[0].replace(/\D/g, ""), line, !/[^\d.,]/.test(run[0])); if (found) reads.push({ length: run[0].length, said: [found.split(" ")] }); }
  // "1,2,3" is a list, so its numbers do count one by one.
  if (run && /^\d+([.,]\d+){2,}$/.test(run[0])) skip = 0;
  return { reads, skip };
}
/** "March 10" is said "tenth". Elsewhere only the first of the month is, and "4" for "quarto" (a room) is a mistake to hear. */
const bareOrdinal = (l: Lang, n: number) => (l === en || l === de || n === 1 ? l.ordinal(n) : []);

/** Every place where `some` stands inside `all` as whole words. */
function placesOf(some: string[], all: string[]) {
  const out: number[] = [];
  for (let i = 0; i <= all.length - some.length; i++) if (some.every((x, k) => all[i + k] === x)) out.push(i);
  return out;
}

const SHORT = new RegExp(`(?<![\\p{L}\\d'’])(kg|km|cm|mins?|mn|hrs?)${EDGE}`, "giu"), SLASH = /\s?\/\s?(?=(\p{L}+))/gu, HALF_DAY = /(?<=\s|\d)([ap])\.?\s?m\.?(?!\p{L})/giu;
/** Units with no digits before them ("al kg"), "2 €/kg" and "8 a. m.", in the words of the line. */
function spellUnits(l: Lang, text: string, line: string[]): string {
  const fits = (s: string) => placesOf(words(s), line).length > 0;
  return text
    .replace(SLASH, (all, unit: string) => l.per.find((p) => [unit, ...(unitsOf(l, unit) ?? [])].some((u) => fits(`${p} ${u}`)))?.replace(/^.*$/, " $& ") ?? all)
    .replace(SHORT, (all) => unitsOf(l, all)?.find(fits) ?? all)
    .replace(HALF_DAY, (all, half: string) => l.halves[half.toLowerCase() as "a" | "p"].find(fits) ?? all);
}

const HAS_NUMBER = /[0-9０-９½]/, JAPANESE = /[\u3040-\u30ff\u3400-\u9fff]/;
const tidy = (s: string) => s.replace(/[０-９：．，％￥]/g, (c) => c.normalize("NFKC")).replace(/[\u00a0\u202f\u2009]/g, " ");
/** The languages a line may be in: the one we were told, or any. */
function langsOf(lang?: string): Lang[] {
  const one = lang && BY_ID[lang.slice(0, 2)];
  return one ? [one] : lang ? [] : LANGS;
}

/**
 * `heard` with its digits written as words, in the reading that is in `expected`. Digits with no such reading stay.
 * `lang`: the language of the line, as a course id or a language tag. Without it every language is tried.
 */
export function spellOut(heard: string, expected: string, lang?: string): string {
  if (lang ? lang.startsWith("ja") : JAPANESE.test(heard)) return spellOutJa(tidy(heard), expected);
  if (!HAS_NUMBER.test(heard) && !/\/|\b(?:kg|km|cm|min|mn)\b/i.test(heard)) return heard;
  const text = tidy(heard);
  const line = words(expected);
  if (!line.length) return heard;
  let best = heard, most = -1;
  for (const l of langsOf(lang)) {
    const out = spellUnits(l, spellNumbers(l, text, line), line);
    // The language of the line is the one that explains the most of it.
    const found = out === text ? 0 : words(out).filter((x) => line.includes(x)).length;
    if (found > most) { most = found; best = out; }
  }
  if (!lang && most <= 0) { const ja = spellOutJa(text, expected); if (ja !== text) return ja; }
  return best;
}

function spellNumbers(l: Lang, text: string, line: string[]): string {
  let out = "", from = 0, last = -1;
  for (let i = 0; i < text.length;) {
    // "9-5" is said "nine to five".
    const dash = last === i ? /^\s?[-–]\s?(?=[€$£]?\d)/.exec(text.slice(i, i + 4)) : null;
    if (dash && l.to.includes(line[from])) { out += ` ${line[from]} `; from++; i += dash[0].length; continue; }
    const digit = /[0-9½]/.test(text[i]), sign = !digit && /[€$£RU]/.test(text[i]) && /^(?:R\$|US\$|[€$£])\s?\d/.test(text.slice(i, i + 5));
    if ((!digit && !sign) || (digit && /[0-9]/.test(text[i - 1] ?? "") && last !== i)) { out += text[i++]; continue; }
    const { reads, skip } = readAt(l, text, i, line), before = words(out).at(-1);
    let best: { length: number; at: number; words: number; rank: number[] } | null = null;
    for (const r of reads) {
      let after: string | undefined;
      for (const ws of r.said) for (const at of placesOf(ws, line)) {
        after ??= words(text.slice(i + r.length, i + r.length + 40))[0] ?? "";
        // More of what was heard first, then more of the line, then the place whose neighbours were heard too, then the nearest one.
        const rank = [r.length, ws.length, Number(line[at - 1] === before) + Number(line[at + ws.length] === (after || undefined)), Number(at >= from), -at];
        const d = best ? rank.findIndex((x, k) => x !== best!.rank[k]) : 0;
        if (!best || (d >= 0 && rank[d] > best.rank[d])) best = { length: r.length, at, words: ws.length, rank };
      }
    }
    if (!best || best.length < skip && !/^[€$£]/.test(text[i])) { const keep = Math.max(skip, 1); out += text.slice(i, i + keep); i += keep; continue; }
    out += `${/[\p{L}\d]$/u.test(out) ? " " : ""}${line.slice(best.at, best.at + best.words).join(" ")} `;
    from = best.at + best.words;
    i += best.length;
    last = i;
  }
  return out;
}

/**
 * The same for an answer the learner makes up, where there is no line to look in ("je me lève à _ heures"): "7h30" as
 * "7 heures 30" and "7 heures et demie", "12 €" as "12 euros". The number itself stays in digits.
 */
export function openUp(heard: string, lang?: string): string[] {
  if (!/\d/.test(heard)) return [];
  const text = tidy(heard), out = new Set<string>();
  for (const l of langsOf(lang)) for (let form = 0; form < 3; form++) {
    out.add(text
      .replace(/(\d{1,2})\s?(?:[:h]|Uhr|heures?)\s?(\d{2})(?!\d)(?:\s?(?:h|Uhr))?/giu, (all, h: string, m: string) => l.clock(+h, +m)[form] ?? l.clock(+h, +m)[0])
      .replace(/(\d{1,2})\s?h(?![\p{L}'’])/giu, (all, h: string) => `${h} ${l.units.h[Math.min(form, l.units.h.length - 1)]}`)
      .replace(new RegExp(`(${SIGN})\\s?(${NUM}(?:[.,]\\d{1,2})?)`, "gu"), (all, u: string, n: string) => `${n} ${unitsOf(l, u)?.at(form ? -1 : 0) ?? u}`)
      .replace(new RegExp(`(\\d)\\s?(${UNIT})${EDGE}`, "giu"), (all, d: string, u: string) => `${d} ${unitsOf(l, u)?.at(form ? -1 : 0) ?? u}`));
  }
  return [...out].filter((x) => x !== text);
}

/** Our line in kana, with the particles written as they are in Japanese. */
const kanaLine = (line: string) => line.split(/\s+/).map((w) => ({ wa: "は", e: "へ", o: "を" })[w] ?? romajiToKana(w)).join("").replace(/[^\u3040-\u30ff]/g, "");

/** The same for Japanese, where a number and its counter are one run of kana. Its kanji are read too, in the way that fits the line. */
function spellOutJa(heard: string, expected: string): string {
  return readKanjiFor(numbersJa(heard, expected), hasJapanese(expected) ? expected : kanaLine(expected));
}

function numbersJa(heard: string, expected: string): string {
  const flat = (s: string) => norm(s).replace(/[ ']/g, ""), run = flat(expected), pick = (all: string[]) => all.filter((x) => run.includes(flat(x))).sort((a, b) => b.length - a.length)[0];
  const text = heard
    .replace(/¥\s?([0-9][0-9,.]*[万千]?[0-9,]*)円?/g, "$1円")
    .replace(/([0-9])\s+(?=[〇一二三四五六七八九十百千万]|[ヵヶか箇カケ]月)/g, "$1")
    .replace(/([0-9]{1,2}):([0-9]{2})/g, (whole, h: string, m: string) => {
      const hour = pick(COUNTERS.時(+h)) ?? pick(COUNTERS.時(+h % 12)), minute = +m ? pick([...jaMinutes(+m), ...(+m === 30 ? ["はん"] : [])]) : "";
      return hour !== undefined && minute !== undefined ? hour + minute : whole;
    })
    .replace(/時\s?(?:30|三十)\s?分/g, (whole) => (pick(["じはん"]) ? "時半" : whole))
    // One digit after the other, as in a phone number, with the の people say between its groups.
    .replace(/[0-9]{3,20}(?!,[0-9]{3})/g, (digits) => {
      const said = (s: string) => [...s].map((d) => jaDigits[+d]).join("");
      return pick([said(digits), ...Array.from({ length: digits.length - 1 }, (_, i) => `${said(digits.slice(0, i + 1))}の${said(digits.slice(i + 1))}`)]) ?? digits;
    });
  return text.replace(JA_NUMBER, (whole, n: string, counter: string | undefined, half: string | undefined, offset: number) => {
    const value = jaValue(n), kanji = !/[0-9]/.test(n);
    // A kanji that is part of another word (一緒) is not a number.
    if (kanji && !counter && /^[\u3400-\u9fff]/.test(text.slice(offset + whole.length))) return whole;
    if (!(value < 100_000_000)) return whole;
    const say = pick(counter ? COUNTERS[counter](value) : jaNumber(value));
    if (say) return say + (half ? "はん" : "");
    const alone = counter ? pick(jaNumber(value)) : undefined;
    // Nothing fits: in digits, so that a part of it isn't found in the line later (the 五分 of 十五分).
    return (alone ?? String(value)) + (counter ?? "") + (half ?? "");
  });
}
