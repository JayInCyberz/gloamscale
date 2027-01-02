/** Whether a text is the code Path of Building and poe.ninja hand out:
 * compressed text in letters, which always starts the same way */
export const looksLikeCode = (text: string) =>
  /^e[AFJN][\w+/=-]{300,}$/.test(text.trim());
