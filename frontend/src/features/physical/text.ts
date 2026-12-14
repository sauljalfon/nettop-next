/** "1 rack", "3 racks"; `many` for a word that is not just "s" more: "2 switches". */
export const plural = (n: number, word: string, many = `${word}s`) =>
  `${n} ${n === 1 ? word : many}`
