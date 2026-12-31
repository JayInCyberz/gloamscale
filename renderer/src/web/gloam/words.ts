// "a Warrior", "an Invoker": the word that goes before a name the app fills in.

/** starts with a vowel sound: "Invoker", "hour", "8 s", "11 s" */
const AN = /^(?:[aeiou]|hour|honou?r|heir|8|1[18](?!\d))/i;
/** a vowel letter, but not a vowel sound: "unique", "useful", "one hand mace" */
const NOT = /^(?:uni|use|usu|uti|eu|one\b|once\b)/i;

/** "a Warrior", "an Invoker", "an 8 s break" */
export function aOrAn(word: string): string {
  const t = word.trimStart();
  return `${AN.test(t) && !NOT.test(t) ? "an" : "a"} ${word}`;
}
