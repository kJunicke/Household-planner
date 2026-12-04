import { ref } from 'vue'

/** So lange muss an einer Sache Ruhe sein, bevor sie den Abschnitt wechselt. */
const SETTLE_MS = 2500

interface SectionThing {
  id: string
  total: number
  need: number
  complete: boolean
}

/**
 * In welchem Abschnitt einer Mitbringliste eine Sache steht: oben („Fehlt
 * noch“) oder unten („Vollständig“). Sie wechselt erst, wenn sich an ihren
 * Mengen eine Weile nichts getan hat, egal durch wen. Sonst rutschte die Zeile
 * beim schnellen Tippen weg und der nächste Tipp träfe die Sache darunter.
 * Auch solange ihr Fenster offen ist, bleibt sie stehen.
 */
export function createBringSections() {
  const down = ref(new Set<string>())
  const known = new Map<string, SectionThing>()
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  let held: string | null = null

  const place = (id: string) => {
    timers.delete(id)
    if (id === held) return
    if (known.get(id)?.complete) down.value.add(id)
    else down.value.delete(id)
  }

  const placeLater = (id: string) => {
    clearTimeout(timers.get(id))
    timers.set(
      id,
      setTimeout(() => place(id), SETTLE_MS),
    )
  }

  const close = () => {
    timers.forEach((timer) => clearTimeout(timer))
    timers.clear()
    known.clear()
    down.value.clear()
  }

  return {
    isDown: (id: string) => down.value.has(id),
    /** Eine Liste wird aufgeschlagen: alles steht sofort an seinem Platz. */
    open(things: readonly SectionThing[]) {
      close()
      for (const thing of things) {
        known.set(thing.id, thing)
        place(thing.id)
      }
    },
    /** Neuer Stand der aufgeschlagenen Liste. */
    update(things: readonly SectionThing[]) {
      for (const thing of things) {
        const before = known.get(thing.id)
        known.set(thing.id, thing)
        if (before && before.total === thing.total && before.need === thing.need) continue
        placeLater(thing.id)
      }
    },
    /** Das Fenster dieser Sache ist offen; `null`: keines mehr. */
    hold(id: string | null) {
      const before = held
      held = id
      if (before) placeLater(before)
    },
    close,
  }
}
