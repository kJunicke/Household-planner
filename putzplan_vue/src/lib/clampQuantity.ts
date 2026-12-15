/**
 * Menge aus einem Eingabefeld: ganze Zahl, mindestens 1. Leer, Unsinn oder 0
 * wird zu 1, Nachkommastellen fallen weg (abgerundet, nicht gerundet). Eine
 * Obergrenze setzt diese Funktion nicht.
 */
export const clampQuantity = (value: unknown): number => Math.max(1, Math.floor(Number(value) || 1))
