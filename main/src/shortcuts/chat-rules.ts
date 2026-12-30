/** The only lines this app ever types: a few commands, or a whisper to one player */
const ALLOWED = [
  /^\/(hideout|leave|reloaditemfilter)$/,
  /^\/(invite|tradewith|kick) [^\s/@#$%&]\S{0,60}$/u,
  /^@[^\s/@#$%&]\S{0,60} [^\r\n]{1,200}$/u,
];

export const mayType = (text: string) => ALLOWED.some((r) => r.test(text));
