// "a Warrior", "an Invoker": the word that goes before a name the app fills in.

/** starts with a vowel sound: "Invoker", "hour", "8 s", "11 s" */
const AN = /^(?:[aeiou]|hour|honou?r|heir|8|1[18](?!\d))/i;
/** a vowel letter, but not a vowel sound: "unique", "useful", "one hand mace" */
const NOT = /^(?:uni|use|usu|uti|eu|one\b|once\b)/i;

/** gear that comes in pairs */
const PAIR =
  /\b(?:Gloves|Boots|Mitts|Greaves|Bracers|Gauntlets|Wraps|Sabatons|Sandals|Cuffs|Shoes|Leggings|Slippers|Manchettes|Cuisses|Vestments)$/;

/** "a Warrior", "an Invoker", "an 8 s break", and just "Sekhema Sandals" */
export function aOrAn(word: string): string {
  if (PAIR.test(word)) return word;
  const t = word.trimStart();
  return `${AN.test(t) && !NOT.test(t) ? "an" : "a"} ${word}`;
}

/** a line that ends like this goes on in the next one */
const CUT =
  /(?:^| )(?:by|an?|the|to|of|with|and|or|for|from|on|in|equal|that|your|you've|Surpassing|also|\d+% (?:more|less|increased|reduced))$/;
/** "a further reroll to choose from" is a whole sentence */
const DONE = /\bchoose from$/;
/** The game breaks long mods over two lines: this makes one of them again */
export const whole = (lines: string[]) =>
  lines.reduce<string[]>((a, l) => {
    const last = a[a.length - 1];
    return last && (/^[a-z]/.test(l) || (CUT.test(last) && !DONE.test(last)))
      ? [...a.slice(0, -1), `${last} ${l}`]
      : [...a, l];
  }, []);
