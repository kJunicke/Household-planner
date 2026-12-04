/**
 * Die Werkzeuge des Assistenten für Mitbringlisten (CONTEXT.md § Mitbringliste).
 * Anlegen und Umbenennen steht bei den anderen Listen (`listTools.ts`).
 *
 * Eintragen und „Mein Einkauf“ abhaken kann er nur für die Person, die fragt;
 * der Store kennt nur ihren eigenen Anteil.
 */
import type { useBringStore } from '@/stores/bringStore'
import type { BringList, BringShare, BringThing } from '@/types/Bring'
import { coverage, sameThing, withCount } from '@/lib/bringRules'
import { BRING_COUNT_MAX } from '@/lib/limits'
import { guestLinkLoss, label, outcomeOf, type ListToolStores } from './listTools'
import type { AssistantPage, AssistantTool, Change, ChangedEntry, ToolOutcome } from './tools'

/** Der Teil des Stores, den die Werkzeuge brauchen. */
export type BringToolStore = Pick<
  ReturnType<typeof useBringStore>,
  | 'lists'
  | 'thingsOf'
  | 'participantsOf'
  | 'sharesOf'
  | 'myShare'
  | 'createList'
  | 'renameList'
  | 'deleteList'
  | 'addThing'
  | 'updateThing'
  | 'updateMyShare'
  | 'deleteThing'
  | 'snapshot'
  | 'restore'
>

type Stores = Pick<ListToolStores, 'bring' | 'guestLinks'>
type Input = Record<string, unknown>

const pageOf = (listId: string): AssistantPage => ({ area: 'bring', listId })

const unknownList = (listId: string): ToolOutcome => ({
  result: `Unbekannte list_id ${listId} (keine Mitbringliste)`,
  isError: true,
})

const objects = (value: unknown) => (Array.isArray(value) ? (value as Input[]) : [])
const textOf = (value: unknown) => (typeof value === 'string' ? value.trim() : undefined)
/** Eine gebrauchte Menge, wie die Datenbank sie annimmt. */
const needOf = (value: unknown) =>
  Math.min(BRING_COUNT_MAX, Math.max(1, Math.floor(Number(value) || 1)))

/** Sammelt, was ein Aufruf geändert hat, je Sache eine rücknehmbare Änderung. */
function createReport() {
  const done: string[] = []
  const failed: string[] = []
  const hints: string[] = []
  const changes: Change[] = []
  const changed: ChangedEntry[] = []
  return {
    done(thing: BringThing, line: string, undo: () => Promise<boolean>, removed = false) {
      done.push(`${line} (id ${thing.thing_id})`)
      changes.push({ summary: `✓ ${line}`, undo })
      changed.push({
        id: thing.thing_id,
        page: pageOf(thing.list_id),
        ...(removed ? { removed: true } : {}),
      })
    },
    failed: (name: string) => void failed.push(name),
    /** Warum nichts zu ändern war; geht nur an Claude. */
    hint: (why: string) => void hints.push(why),
    outcome: (): ToolOutcome => {
      const hint = hints.join('; ')
      if (done.length + failed.length === 0) {
        return { result: `Nichts geändert. ${hint}`, isError: true }
      }
      const outcome = outcomeOf(done, failed, changes, changed, {
        result: `Erledigt: ${done.join('; ')}`,
        summary: `✓ ${changes.map((c) => c.summary.slice(2)).join('; ')}`,
        nothing: 'Nichts geändert.',
        failedSummary: 'nicht geändert',
      })
      return hint ? { ...outcome, result: `${outcome.result} Nicht geändert: ${hint}` } : outcome
    },
  }
}

const withNote = (text: string, note: string | undefined) => (note ? `${text}, ${note}` : text)

/** Den eigenen Anteil ändern, mit der Zeile dazu und der Rücknahme. */
async function changeMyShare(
  store: BringToolStore,
  list: BringList,
  thing: BringThing,
  count: number,
  note: string | undefined,
) {
  const mine = store.myShare(thing)
  const before: Pick<BringShare, 'count' | 'note' | 'got'> = {
    count: mine?.count ?? 0,
    note: mine?.note ?? '',
    got: mine?.got ?? false,
  }
  const next = withCount(mine, count)
  const ok = await store.updateMyShare(thing, { ...next, ...(note === undefined ? {} : { note }) })
  const line = next.count
    ? `eingetragen: ${withNote(label(thing.name, next.count), note)} (${list.name})`
    : `ausgetragen: ${thing.name} (${list.name})`
  return { ok, line, undo: () => store.updateMyShare(thing, before) }
}

function readList({ bring }: Stores, input: Input): ToolOutcome {
  const listId = String(input.list_id ?? '')
  const list = bring.lists.find((l) => l.list_id === listId)
  if (!list) return unknownList(listId)
  const rows = bring.thingsOf(listId).map((thing) => {
    const shares = bring.sharesOf(thing).filter((s) => s.count > 0)
    const { total, complete } = coverage(thing, shares)
    const parts = [
      `${total} von ${thing.need} zugesagt`,
      ...(thing.note ? [`Notiz für alle: ${thing.note}`] : []),
      ...shares.map(({ person, count, note }) => {
        const got = person.isMe && bring.myShare(thing)?.got
        // Mit Doppelpunkt: „qc-agent 3“ las Claude als den Namen eines anderen.
        return (
          `${person.isMe ? 'der Nutzer selbst' : person.name}: ${count}` +
          `${note ? ` (Notiz: ${note})` : ''}${got ? ' (schon besorgt)' : ''}`
        )
      }),
    ]
    return { complete, line: `- ${thing.name}: ${parts.join('; ')} (id ${thing.thing_id})` }
  })
  const section = (title: string, complete: boolean) => {
    const lines = rows.filter((r) => r.complete === complete).map((r) => r.line)
    return lines.length ? [`${title}:`, ...lines] : [`${title}: nichts`]
  }
  const people = bring
    .participantsOf(listId)
    .map((p) => (p.isMe ? `${p.name} (der Nutzer, der fragt)` : p.name))
  return {
    result: [
      `Mitbringliste „${list.name}“ (id ${listId})`,
      `Teilnehmer: ${people.join(', ')}`,
      ...section('Fehlt noch', false),
      ...section('Vollständig', true),
    ].join('\n'),
  }
}

async function addThings(stores: Stores, input: Input): Promise<ToolOutcome> {
  const { bring } = stores
  const listId = String(input.list_id ?? '')
  const list = bring.lists.find((l) => l.list_id === listId)
  if (!list) return unknownList(listId)

  const report = createReport()
  for (const raw of objects(input.things)) {
    const name = textOf(raw.name)
    if (!name) continue
    const quantity = needOf(raw.quantity)
    const iBring = raw.i_bring === true
    const note = textOf(raw.note)
    const before = sameThing(bring.thingsOf(listId), name)

    if (!before || !iBring) {
      if (!(await bring.addThing(listId, name, quantity, false))) {
        report.failed(name)
        continue
      }
    }
    const thing = sameThing(bring.thingsOf(listId), name)!
    /** Die neue Sache löschen; haben andere inzwischen zugesagt, nur den eigenen Anteil zurücknehmen. */
    const remove = async (withdraw?: () => Promise<boolean>) => {
      const promised = bring.sharesOf(thing).some((s) => s.count > 0 && !s.person.isMe)
      if (!promised) return bring.deleteThing(thing)
      return withdraw ? withdraw() : false
    }

    if (iBring) {
      const had = bring.myShare(thing)?.count ?? 0
      const share = await changeMyShare(bring, list, thing, had + quantity, note)
      if (share.ok) report.done(thing, share.line, before ? share.undo : () => remove(share.undo))
      else if (before) report.failed(name)
      else {
        // Die Sache steht trotzdem auf der Liste.
        report.done(thing, `fehlt noch: ${label(name, quantity)} (${list.name})`, () => remove())
        report.failed(`den Nutzer bei ${name} eintragen`)
      }
      continue
    }
    if (note) await bring.updateThing(thing, { note })
    const needed = before ? `${thing.name}, jetzt ${thing.need} gebraucht` : label(name, quantity)
    report.done(
      thing,
      `fehlt noch: ${withNote(needed, note)} (${list.name})`,
      before
        ? () => bring.updateThing(thing, { need: before.need, note: before.note })
        : () => remove(),
    )
  }
  return report.outcome()
}

/** Die Sache zu einer ID, mit ihrer Liste. */
function findThing({ bring }: Stores, thingId: string) {
  for (const list of bring.lists) {
    const thing = bring.thingsOf(list.list_id).find((t) => t.thing_id === thingId)
    if (thing) return { list, thing }
  }
  return null
}

const unknownThing = (thingId: string) => `unbekannte thing_id ${thingId}`

async function setMyShares(stores: Stores, input: Input): Promise<ToolOutcome> {
  const report = createReport()
  for (const raw of objects(input.things)) {
    const id = String(raw.thing_id ?? '')
    const found = findThing(stores, id)
    if (!found) {
      report.hint(unknownThing(id))
      continue
    }
    const { list, thing } = found
    const mine = stores.bring.myShare(thing)
    const count = Number(raw.count ?? mine?.count ?? 0)
    if (raw.count === undefined && count === 0) {
      report.hint(`${thing.name}: der Nutzer bringt davon nichts mit, count fehlt`)
      continue
    }
    const note = textOf(raw.note)
    if (mine && count === mine.count && (note ?? mine.note) === mine.note) {
      report.hint(`${thing.name}: steht schon so da`)
      continue
    }
    const share = await changeMyShare(stores.bring, list, thing, count, note)
    if (share.ok) report.done(thing, share.line, share.undo)
    else report.failed(thing.name)
  }
  return report.outcome()
}

const idsOf = (input: Input) => (Array.isArray(input.thing_ids) ? input.thing_ids.map(String) : [])

async function checkMyThings(stores: Stores, input: Input): Promise<ToolOutcome> {
  const { bring } = stores
  const got = input.got !== false
  const report = createReport()
  for (const id of idsOf(input)) {
    const found = findThing(stores, id)
    if (!found) {
      report.hint(unknownThing(id))
      continue
    }
    const { list, thing } = found
    const mine = bring.myShare(thing)
    if (!mine?.count) {
      report.hint(`${thing.name}: bringt der Nutzer nicht mit`)
    } else if (mine.got === got) {
      report.hint(`${thing.name}: steht schon so da`)
    } else if (await bring.updateMyShare(thing, { got })) {
      report.done(
        thing,
        `${got ? 'besorgt' : 'wieder offen'}: ${thing.name} (Mein Einkauf, ${list.name})`,
        () => bring.updateMyShare(thing, { got: !got }),
      )
    } else report.failed(thing.name)
  }
  return report.outcome()
}

async function updateThings(stores: Stores, input: Input): Promise<ToolOutcome> {
  const { bring } = stores
  const report = createReport()
  for (const raw of objects(input.things)) {
    const id = String(raw.thing_id ?? '')
    const found = findThing(stores, id)
    if (!found) {
      report.hint(unknownThing(id))
      continue
    }
    const { list, thing } = found
    const { name, need, note } = thing
    const patch = {
      name: textOf(raw.name) || name,
      need: raw.need === undefined ? need : needOf(raw.need),
      note: textOf(raw.note) ?? note,
    }
    const what = [
      ...(patch.name !== name ? [`„${patch.name}“`] : []),
      ...(patch.need !== need ? [`${patch.need} gebraucht`] : []),
      ...(patch.note !== note ? [patch.note ? `Notiz „${patch.note}“` : 'ohne Notiz'] : []),
    ]
    if (what.length === 0) report.hint(`${name}: steht schon so da`)
    else if (await bring.updateThing(thing, patch)) {
      report.done(thing, `geändert: ${name} → ${what.join(', ')} (${list.name})`, () =>
        bring.updateThing(thing, { name, need, note }),
      )
    } else report.failed(name)
  }
  return report.outcome()
}

async function deleteThings(stores: Stores, input: Input): Promise<ToolOutcome> {
  const { bring } = stores
  const ids = idsOf(input)
  const targets = ids.flatMap((id) => findThing(stores, id) ?? [])
  if (targets.length === 0 || targets.length < ids.length) {
    return { result: `Nichts gelöscht, unbekannte thing_ids in: ${ids.join(', ')}`, isError: true }
  }
  // Mit der Sache verschwindet, was andere dafür zugesagt haben.
  const what = targets.map(({ thing }) => {
    const others = bring.sharesOf(thing).filter((s) => s.count > 0 && !s.person.isMe)
    const names = others.map((s) => s.person.name).join(', ')
    return names ? `${thing.name} (zugesagt von ${names})` : thing.name
  })
  const lists = [...new Set(targets.map((t) => t.list.name))]
  return {
    result: 'Wartet auf die Bestätigung des Nutzers.',
    deleteCard: {
      what: `${what.join(', ')} (${lists.join(', ')})`,
      confirm: async () => {
        const report = createReport()
        for (const { list, thing } of targets) {
          const { participants, shares } = bring.snapshot(list.list_id)
          if (!(await bring.deleteThing(thing))) {
            report.failed(thing.name)
            continue
          }
          report.done(
            thing,
            `gelöscht: ${thing.name} (${list.name})`,
            () =>
              bring.restore({
                participants,
                things: [thing],
                shares: shares.filter((s) => s.thing_id === thing.thing_id),
              }),
            true,
          )
        }
        return report.outcome()
      },
    },
  }
}

async function deleteList(stores: Stores, input: Input): Promise<ToolOutcome> {
  const { bring } = stores
  const listId = String(input.list_id ?? '')
  if (!bring.lists.some((l) => l.list_id === listId)) return unknownList(listId)
  // Der Stand von jetzt, zum Zurückholen.
  const snapshot = bring.snapshot(listId)
  const things = snapshot.things.length
  const what =
    `Mitbringliste „${snapshot.list.name}“ ` +
    (things ? `mit ${things} ${things === 1 ? 'Sache' : 'Sachen'}` : 'ohne Sachen')
  const guests = snapshot.participants
    .filter(
      (p) =>
        !p.user_id &&
        snapshot.shares.some((s) => s.participant_id === p.participant_id && s.count > 0),
    )
    .map((p) => p.name)
  const guestLoss = guests.length
    ? `; mit Rückgängig kommt nicht zurück, was Gäste zugesagt haben (${guests.join(', ')})`
    : ''
  return {
    result: 'Wartet auf die Bestätigung des Nutzers.',
    deleteCard: {
      what: `${what}${guestLoss}${await guestLinkLoss(stores, listId)}`,
      confirm: async () => {
        if (!(await bring.deleteList(listId))) {
          return {
            result: 'Löschen fehlgeschlagen',
            isError: true,
            summary: `✗ nicht gelöscht: ${what}`,
          }
        }
        const summary = `✓ gelöscht: ${what}`
        const undo = () => bring.restore(snapshot)
        return {
          result: `Gelöscht: ${what}.`,
          summary,
          undo,
          changes: [{ summary, undo }],
          changed: [{ id: listId, page: pageOf(listId), removed: true }],
        }
      },
    },
  }
}

/** Steht an beiden Werkzeugen, die eintragen: sonst bot Claude an, die Sache mit einer Notiz über den anderen anzulegen. */
const ONLY_SELF =
  'Sagt der Nutzer, dass jemand anderes etwas mitbringt („Sam bringt Salat mit“), lehn ab, ohne ' +
  'Werkzeug und ohne nach der Liste zu fragen: Sam trägt das selbst auf der Mitbringliste ein. ' +
  'Setz die Sache dann auch nicht als fehlend oder mit einer Notiz darauf und biete das nicht an.'

const THING_ID = { type: 'string', description: 'ID aus read_bring_list' }
const THING_IDS = {
  type: 'array',
  items: { type: 'string' },
  description: 'IDs aus read_bring_list',
}

export const bringTools = (stores: Stores): AssistantTool[] => [
  {
    name: 'read_bring_list',
    description:
      'Zeigt eine Mitbringliste: was noch fehlt, was vollständig zugesagt ist und wer was ' +
      'mitbringt, je Sache mit ID, Mengen und Notizen. Nutze es für Fragen danach und bevor du ' +
      'etwas einträgst, änderst oder löschst.',
    input_schema: {
      type: 'object',
      properties: {
        list_id: {
          type: 'string',
          description:
            'ID der Mitbringliste aus der Übersicht. Passen mehrere auf das Gesagte, frag nach.',
        },
      },
      required: ['list_id'],
    },
    execute: async (input) => readList(stores, input),
  },
  {
    name: 'add_bring_things',
    description:
      'Setzt Sachen auf eine Mitbringliste (was für einen Anlass gebraucht wird und wer was ' +
      'mitbringt). Ohne i_bring fehlt die Sache noch; mit i_bring bringt sie der Nutzer selbst ' +
      'mit („ich bringe zwei Kisten Wasser zum Grillen mit“). Lies die Liste vorher mit ' +
      'read_bring_list: steht die Sache schon da, auch unter ähnlichem Namen, nimm ' +
      `set_my_bring_share oder update_bring_things. ${ONLY_SELF}`,
    input_schema: {
      type: 'object',
      properties: {
        list_id: {
          type: 'string',
          description:
            'ID der Mitbringliste aus der Übersicht. Passen mehrere auf das Gesagte, frag nach.',
        },
        things: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string', description: 'Wie gesagt, nur ohne Zahl: „Kisten Wasser“' },
              quantity: { type: 'integer', minimum: 1, description: 'Menge, Standard 1' },
              i_bring: {
                type: 'boolean',
                description:
                  'true nur, wenn der Nutzer sagt, dass er selbst sie mitbringt; nie für andere',
              },
              note: { type: 'string', description: 'Notiz dazu, z. B. „vegan“; optional' },
            },
            required: ['name'],
          },
        },
      },
      required: ['list_id', 'things'],
    },
    execute: (input) => addThings(stores, input),
  },
  {
    name: 'set_my_bring_share',
    description:
      'Ändert, was der Nutzer, der fragt, selbst von Sachen einer Mitbringliste mitbringt: Menge ' +
      `und Notiz zu seinem Teil. ${ONLY_SELF}`,
    input_schema: {
      type: 'object',
      properties: {
        things: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              thing_id: THING_ID,
              count: {
                type: 'integer',
                minimum: 0,
                description:
                  'So viel bringt er insgesamt mit, nicht so viel mehr; 0 = doch nichts. Fehlt es, ' +
                  'bleibt die Menge.',
              },
              note: { type: 'string', description: 'Notiz zu seinem Teil; leer löscht sie' },
            },
            required: ['thing_id'],
          },
        },
      },
      required: ['things'],
    },
    execute: (input) => setMyShares(stores, input),
  },
  {
    name: 'check_my_bring_things',
    description:
      'Hakt unter „Mein Einkauf“ einer Mitbringliste ab, was der Nutzer für den Anlass schon ' +
      'besorgt hat, oder öffnet es mit got: false wieder. Geht nur für Sachen, die er selbst ' +
      'mitbringt.',
    input_schema: {
      type: 'object',
      properties: {
        thing_ids: THING_IDS,
        got: { type: 'boolean', description: 'true = besorgt (Standard), false = wieder offen' },
      },
      required: ['thing_ids'],
    },
    execute: (input) => checkMyThings(stores, input),
  },
  {
    name: 'update_bring_things',
    description:
      'Ändert Sachen einer Mitbringliste für alle: Name, insgesamt gebrauchte Menge, Notiz für ' +
      'alle. Nur die genannten Felder ändern sich. Was der Nutzer selbst mitbringt, ändert ' +
      'set_my_bring_share.',
    input_schema: {
      type: 'object',
      properties: {
        things: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              thing_id: THING_ID,
              name: { type: 'string' },
              need: { type: 'integer', minimum: 1, description: 'Insgesamt gebrauchte Menge' },
              note: { type: 'string', description: 'Notiz für alle; leer löscht sie' },
            },
            required: ['thing_id'],
          },
        },
      },
      required: ['things'],
    },
    execute: (input) => updateThings(stores, input),
  },
  {
    name: 'delete_bring_things',
    description:
      'Löscht Sachen ganz von ihrer Mitbringliste, samt allem, was dafür zugesagt ist. Bringt nur ' +
      'der Nutzer sie doch nicht mit, ist das set_my_bring_share mit count 0. Vor dem Löschen zeigt ' +
      'die App eine Karte mit „Löschen“ und „Abbrechen“; frag darum nicht selbst nach.',
    input_schema: {
      type: 'object',
      properties: { thing_ids: THING_IDS },
      required: ['thing_ids'],
    },
    execute: (input) => deleteThings(stores, input),
  },
  {
    name: 'delete_bring_list',
    description:
      'Löscht eine ganze Mitbringliste mit allem, was darauf steht und zugesagt ist. Vor dem ' +
      'Löschen zeigt die App eine Karte mit „Löschen“ und „Abbrechen“; frag darum nicht selbst nach.',
    input_schema: {
      type: 'object',
      properties: {
        list_id: { type: 'string', description: 'ID der Mitbringliste aus der Übersicht' },
      },
      required: ['list_id'],
    },
    execute: (input) => deleteList(stores, input),
  },
]
