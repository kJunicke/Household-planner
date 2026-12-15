/**
 * Was jedes Werkzeugmodul braucht: das Fehlerergebnis, das Ergebnis einer
 * rücknehmbaren Änderung, das Ergebnis aus vielen einzelnen Änderungen, das
 * Ergebnis vor der Löschkarte, Name mit Menge und das Lesen einer ID-Liste aus
 * der Eingabe. Was nur ein Bereich teilt, steht in dessen
 * `…ToolShared.ts`.
 */
import { undoAll, type Change, type ChangedEntry, type ToolOutcome } from './tools'

/** Ohne den Erfolgs-Toast des Stores: den Toast mit Rückgängig zeigt der Chat. */
export const QUIET = { quiet: true }

/** Das Fehlerergebnis für Claude. */
export const error = (result: string): ToolOutcome => ({ result, isError: true })

/**
 * Ein Ergebnis aus genau einer rücknehmbaren Änderung; die App führt zu `shown`
 * (dem geänderten Eintrag oder dem, in dem er steht), und es leuchtet auf.
 */
export function oneChange(result: string, change: Change, shown: ChangedEntry): ToolOutcome {
  return {
    result,
    summary: change.summary,
    undo: undoAll([change.undo]),
    changed: [shown],
    changes: [change],
  }
}

/**
 * Ein Lösch-Werkzeug löscht nicht selbst: es legt die Karte vor, und Claude
 * erfährt nur, dass der Nutzer entscheidet. `confirm` löscht nach „Löschen“.
 */
export const askToDelete = (what: string, confirm: () => Promise<ToolOutcome>): ToolOutcome => ({
  result: 'Wartet auf die Bestätigung des Nutzers.',
  deleteCard: { what, confirm },
})

/** Eine Liste von IDs in der Eingabe, z. B. `entry_ids`, als Texte; fehlt sie, keine. */
export const idList = (value: unknown) => (Array.isArray(value) ? value.map(String) : [])

/** Name mit Menge, z. B. „2× Handtuch“; eine Menge von 1 steht nicht da. */
export const label = (name: string, quantity: number) =>
  quantity > 1 ? `${quantity}× ${name}` : name

/** Ergebnis eines schreibenden Werkzeugs aus seinen einzelnen Änderungen. */
export function outcomeOf(
  done: string[],
  failed: string[],
  changes: Change[],
  changed: ChangedEntry[],
  texts: { result: string; summary: string; nothing: string; failedSummary: string },
): ToolOutcome {
  const notDone = failed.length ? ` Fehlgeschlagen: ${failed.join(', ')}` : ''
  if (done.length === 0) {
    return {
      ...error(`${texts.nothing}${notDone}`),
      ...(failed.length ? { summary: `✗ ${texts.failedSummary}: ${failed.join(', ')}` } : {}),
    }
  }
  return {
    result: `${texts.result}.${notDone}`,
    summary: texts.summary,
    ...(changes.length ? { undo: undoAll(changes.map((c) => c.undo)), changes, changed } : {}),
  }
}
