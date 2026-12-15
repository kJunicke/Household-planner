/**
 * Das Werkzeug-Register für die Tests der Werkzeugmodule: jeder Test gibt nur
 * die gefälschten Stores seines Bereichs, die übrigen sind leer. Nur von Tests
 * importiert.
 */
import { assistantTools, type ToolDeps } from './tools'

type Callbacks = 'goToPage' | 'currentUserId'

/** Gefälschte Stores brauchen nur, was ihr Test aufruft; darum ohne Typprüfung. */
type Fakes = Partial<Pick<ToolDeps, Callbacks>> & {
  [K in Exclude<keyof ToolDeps, Callbacks>]?: unknown
}

export function testRegistry(fakes: Fakes = {}) {
  return assistantTools({
    shopping: { lists: [], items: [] },
    lists: {},
    notes: { notes: [] },
    tasks: {},
    pots: {},
    expenses: {},
    goToPage: () => {},
    currentUserId: () => 'me',
    ...fakes,
  } as unknown as ToolDeps)
}
