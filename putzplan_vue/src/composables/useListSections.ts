/**
 * Sitzungszustand der Kategorie-Sektionen einer Liste — geteilt von Einkauf
 * (`ShoppingView`) und Checkliste (`ChecklistView`, Packliste und To-do).
 *
 * Hier steht, was in beiden Ansichten Zeile für Zeile gleich war: die
 * Add-Zeile je Kategorie (Entwurf, Menge, Vorschläge), Auf- und Zuklappen,
 * die gedämpften leeren Kategorien und das Plus im Kategoriekopf. Was die
 * Ansichten unterscheidet, kommt als Option herein und ist dort begründet:
 * wann eine Kategorie als leer gilt, was offen startet, wann die Add-Zeile
 * offen steht und ob das Feld vor oder nach dem Speichern geleert wird.
 *
 * Nichts davon wird gespeichert. `reset()` räumt alles ab; die Ansicht ruft es
 * beim Listenwechsel, zusammen mit ihrem eigenen Zustand.
 */
import { ref, watch } from 'vue'
import { clampQuantity } from '@/lib/clampQuantity'
import { nameSuggestions } from '@/lib/nameSuggestions'

/** Mindestgestalt einer Sektion, die beide Ansichten erfüllen. */
interface SectionGroup {
  key: string
  category: string | null
  items: readonly { name: string }[]
}

interface ListSectionsOptions<G extends SectionGroup> {
  /** Die angezeigten Sektionen — für das Verfallen des Tipp-Vermerks. */
  groups: () => readonly G[]
  /** Ab wann eine Kategorie leer und damit gedämpft ist. */
  isEmpty: (group: G) => boolean
  /** Ob eine Sektion ohne Handgriff offen steht. */
  openByDefault: (group: G) => boolean
  /** Ob die Add-Zeile ohne Handgriff offen steht. */
  addOpenByDefault: (group: G) => boolean
  /** Alle bekannten Einträge des Haushalts, Quelle der Namensvorschläge. */
  knownItems: () => readonly { name: string }[]
  /** Legt den Eintrag aus der Add-Zeile an. */
  addItem: (group: G, name: string, quantity: number) => Promise<unknown>
  /** Feld vor dem Speichern leeren (sofort) oder erst danach. */
  clearDraft: 'before-add' | 'after-add'
}

export function useListSections<G extends SectionGroup>(options: ListSectionsOptions<G>) {
  const addDraft = ref<Record<string, string>>({})
  const addQty = ref<Record<string, number>>({})
  const qtyFieldOpen = ref<Set<string>>(new Set())
  const forcedAddOpen = ref<Set<string>>(new Set())
  const sectionOverride = ref<Map<string, boolean>>(new Map())
  const suggestFocusKey = ref<string | null>(null)

  // --- Gedämpfte (leere) Kategorien ------------------------------------------
  // Abgeleiteter Zustand, nichts Gespeichertes: eine leere Kategorie ist
  // gedämpft, bis sie in dieser Sitzung angetippt wurde. `undampedCategories`
  // hält NUR den Tipp fest — ob eine Kategorie noch leer ist, wird live
  // geprüft, sonst würde eine später wieder geleerte Kategorie fälschlich
  // normal groß hängen bleiben (siehe Watcher unten).
  const undampedCategories = ref<Set<string>>(new Set())
  const isCategoryDamped = (group: G): boolean =>
    options.isEmpty(group) && !undampedCategories.value.has(group.key)
  const touchCategory = (key: string) => {
    undampedCategories.value.add(key)
  }

  // Sobald eine Kategorie wieder Einträge trägt, verfällt ihr Tipp-Vermerk.
  // Bleibt er stehen, würde eine später erneut geleerte Kategorie fälschlich
  // normal groß bleiben — der Tipp darf nicht ewig nachwirken.
  watch(options.groups, (groups) => {
    for (const group of groups) {
      if (!options.isEmpty(group)) undampedCategories.value.delete(group.key)
    }
  })

  const reset = () => {
    addDraft.value = {}
    addQty.value = {}
    qtyFieldOpen.value = new Set()
    sectionOverride.value = new Map()
    forcedAddOpen.value = new Set()
    suggestFocusKey.value = null
    undampedCategories.value = new Set()
  }

  // --- Auf- und Zuklappen ----------------------------------------------------
  const isSectionOpen = (group: G): boolean => {
    const override = sectionOverride.value.get(group.key)
    return override !== undefined ? override : options.openByDefault(group)
  }
  const toggleSection = (group: G) => {
    sectionOverride.value.set(group.key, !isSectionOpen(group))
  }

  // --- Kontextuelle Add-Zeile ------------------------------------------------
  const isAddOpen = (group: G): boolean =>
    forcedAddOpen.value.has(group.key) || options.addOpenByDefault(group)

  // Der Plus-Knopf in der Kopfzeile holt die Zeile auch dann zurück, wenn die
  // Sektion gerade eingeklappt ist — sonst schreibt man ins Unsichtbare.
  const openAddLine = (group: G) => {
    forcedAddOpen.value.add(group.key)
    sectionOverride.value.set(group.key, true)
  }

  // Ein Tipp auf eine GEDÄMPFTE Kategorie heißt „hier will ich etwas
  // hineinlegen": entdämpfen, Abschnitt offen, Eingabezeile offen — über
  // `openAddLine`, denselben Vorrang-Mechanismus, den auch der „+"-Knopf im Kopf
  // benutzt, nicht über eine neue Regel. Eine normale (gefüllte oder bereits
  // entdämpfte) Kategorie klappt weiterhin ganz gewöhnlich über `toggleSection`
  // auf und zu.
  const onCatHeaderClick = (group: G) => {
    if (isCategoryDamped(group)) {
      touchCategory(group.key)
      openAddLine(group)
      return
    }
    toggleSection(group)
  }

  // --- Namensvorschläge ------------------------------------------------------
  const suggestionsFor = (group: G): string[] =>
    nameSuggestions(addDraft.value[group.key] ?? '', options.knownItems(), group.items)

  // Auch beim Tippen öffnen: ein Vorschlag schließt die Liste, das Feld behält
  // aber den Fokus — ein Fokus-Ereignis kommt bis zum nächsten Feldwechsel nicht.
  const onAddFocus = (key: string) => {
    suggestFocusKey.value = key
  }
  const onAddBlur = () => {
    setTimeout(() => {
      suggestFocusKey.value = null
    }, 200)
  }

  // --- Menge -----------------------------------------------------------------
  const openQtyField = (key: string) => {
    if (!addQty.value[key]) addQty.value[key] = 1
    qtyFieldOpen.value.add(key)
  }
  const closeQtyField = (key: string) => {
    addQty.value[key] = clampQuantity(addQty.value[key])
    qtyFieldOpen.value.delete(key)
  }

  // --- Anlegen ---------------------------------------------------------------
  const clearSectionInput = (key: string) => {
    addDraft.value[key] = ''
    addQty.value[key] = 1
    qtyFieldOpen.value.delete(key)
  }

  const handleSectionAdd = async (group: G) => {
    const name = (addDraft.value[group.key] ?? '').trim()
    if (!name) return
    const qty = clampQuantity(addQty.value[group.key])
    if (options.clearDraft === 'before-add') clearSectionInput(group.key)
    await options.addItem(group, name, qty)
    if (options.clearDraft === 'after-add') clearSectionInput(group.key)
  }

  const selectSuggestion = (group: G, name: string) => {
    addDraft.value[group.key] = name
    suggestFocusKey.value = null
    handleSectionAdd(group)
  }

  return {
    addDraft,
    addQty,
    qtyFieldOpen,
    sectionOverride,
    suggestFocusKey,
    reset,
    isCategoryDamped,
    isSectionOpen,
    isAddOpen,
    openAddLine,
    onCatHeaderClick,
    suggestionsFor,
    onAddFocus,
    onAddBlur,
    openQtyField,
    closeQtyField,
    handleSectionAdd,
    selectSuggestion,
  }
}

/**
 * Kurz nach dem Ablegen hervorgehoben (600 ms, die Dauer der
 * `row-moved`-Animation), damit der Sprung an den neuen Platz nachvollziehbar
 * bleibt. Ein zweites Ablegen in der Zeit startet die Hervorhebung neu.
 */
export function useMoveHighlight() {
  const justMovedId = ref<string | null>(null)
  let moveHighlightTimer: number | null = null

  const markMoved = (itemId: string) => {
    justMovedId.value = itemId
    if (moveHighlightTimer !== null) clearTimeout(moveHighlightTimer)
    moveHighlightTimer = window.setTimeout(() => {
      justMovedId.value = null
    }, 600)
  }

  return { justMovedId, markMoved }
}
