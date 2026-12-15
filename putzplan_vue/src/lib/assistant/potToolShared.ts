/**
 * Was die Topf-Werkzeuge (`potTools.ts`, `expenseTools.ts`) gemeinsam haben:
 * die Seite eines Topfs und der Baustein `pot_id` der Eingabeschemata.
 */
export const POT_ID = { type: 'string', description: 'ID des Topfs aus der Übersicht' }

export const potPage = (potId: string) => ({ area: 'pot', potId }) as const
