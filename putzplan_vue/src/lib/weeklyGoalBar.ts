/**
 * Die Rechnung hinter der Wochenziel-Leiste (`WallStatusBar.vue`, → CONTEXT.md
 * „Wochenziel“): Füllstand, Farbsegmente, Druck und Überlauf-Effekt sind reine
 * Funktionen aus Ziel, Gesamtpunkten und Beiträgen je Mitglied.
 *
 * Die Komponente hält nur noch die Reaktivität und das Markup; Animationen und
 * Layout bleiben in ihrem `<style>`. Die CSS-Variablen aus `goalBurstStyle` sind
 * dort die einzige Schnittstelle.
 */

/** Ein Mitgliedsbeitrag zur laufenden Woche, wie `weeklyContributions` ihn liefert. */
export interface WeeklyContribution {
  userId: string
  name: string
  color: string
  points: number
}

export const isGoalOverflowing = (goal: number, total: number): boolean => goal > 0 && total > goal

export const goalOverflowPoints = (goal: number, total: number): number => Math.max(0, total - goal)

/**
 * Füllstand der **einen** Bahn, in Prozent der Spurbreite.
 *
 * Über dem Ziel bleibt der Balken bei 100 % stehen — das Übermaß trägt nicht
 * mehr die Balkenlänge, sondern das Aufplatzen der rechten Kante (siehe
 * `goalPressure`). Damit skaliert die Leiste rein prozentual mit der
 * Bildschirmbreite und braucht nie eine zweite Bahn.
 */
export const goalFillPercent = (goal: number, total: number): number => {
  if (goal <= 0) return total > 0 ? 100 : 0
  return Math.min(100, (total / goal) * 100)
}

export interface GoalSegment {
  key: string
  color: string
  /** Anteil an der **gefüllten** Strecke, in Prozent. */
  percent: number
  /** Anteil links davon, in Prozent — absolute Position statt Flex-Fluss. */
  offset: number
  points: number
  name: string
}

/**
 * Die Farbsegmente im gefüllten Teil, verhältnistreu nach Punkten.
 *
 * **Warum absolute Positionen statt eines Flex-Containers:** im Flex-Fluss
 * staucht Flexbox die Segmente, sobald ihre Summe die Spurbreite übersteigt,
 * stillschweigend auf die Spur zurück — jeder Füllstand ab 100 %
 * rendert dann pixelidentisch, ohne Fehlermeldung, und `overflow: visible`
 * hilft nicht. Hier ist die Falle strukturell ausgeschlossen: jedes Segment ist
 * `position: absolute` mit `left`/`width` in Prozent seines Containers. Absolut
 * positionierte Kinder nehmen an keinem Flex- oder Block-Fluss teil, es gibt
 * also nichts, was sie stauchen könnte.
 *
 * Zusätzlich kann die Summe hier gar nicht über 100 % steigen: die Prozente
 * beziehen sich auf die **Gesamtpunktzahl** (nicht auf das Ziel), summieren sich
 * also exakt auf 100 % des gefüllten Teils — und der gefüllte Teil ist bei
 * `min(100 %, …)` gedeckelt.
 *
 * Ein Mitglied ohne Punkte behält sein Segment mit Breite 0.
 */
export const goalSegments = (
  contributions: readonly WeeklyContribution[],
  total: number,
): GoalSegment[] => {
  const sum = total
  let offset = 0
  return contributions.map((entry) => {
    const percent = sum > 0 ? (entry.points / sum) * 100 : 0
    const segment: GoalSegment = {
      key: entry.userId,
      color: entry.color,
      percent,
      offset,
      points: entry.points,
      name: entry.name,
    }
    offset += percent
    return segment
  })
}

/**
 * Der Druck im Rohr — das Maß, an dem das Ausmaß des Übertreffens hängt.
 *
 * `P = log2(Punkte / Ziel)`, also 0 bei punktgenau erfülltem Ziel und danach
 * **streng monoton wachsend ohne obere Grenze**: keine Schwelle, ab der jeder
 * Stand gleich aussieht — jede zusätzliche Erledigung erhöht P und damit jede
 * daraus abgeleitete Größe.
 *
 * Warum logarithmisch und nicht linear: linear wäre bei Ziel 1 und 100 Punkten
 * ein hundertfach heftiges Spritzen, das die Leiste sprengt. Der Logarithmus wächst
 * unbegrenzt, aber langsam genug, dass auch absurde Stände in die Leiste
 * passen.
 *
 * Beispiele bei Ziel 30:
 *   50 Pkt  → P = log2(1,667) = 0,737
 *   102 Pkt → P = log2(3,4)   = 1,766
 */
export const goalPressure = (goal: number, total: number): number => {
  if (!isGoalOverflowing(goal, total)) return 0
  return Math.log2(total / goal)
}

/**
 * Der Streifen rechts der Zielkante, in dem die Spritzer fliegen.
 *
 * **Konstant**, nicht druckabhängig. Er ist immer reserviert — auch unterhalb
 * des Ziels —, damit sich beim Überschreiten weder Höhe noch Spurlänge
 * ruckartig ändern. Alles, was im Streifen passiert, ist absolut positioniert
 * und trägt deshalb **nichts** zur Layouthöhe bei.
 *
 * Gespiegelt in `WallStatusBar.vue` (`padding-right` von `.status-bars`,
 * `width` von `.status-burst`): wer den Wert ändert, ändert beide Stellen.
 */
const BURST_GUTTER_PX = 18

/** Obergrenzen, damit der Effekt im Papier bleibt (siehe `goalBurstStyle`). */
const MAX_TRAVEL_PX = BURST_GUTTER_PX - 3
const MAX_LINE_PX = 13
const MAX_JETS = 9

/**
 * Aus dem Druck abgeleitete Größen des Überlaufs — **alle waagerecht**.
 *
 * Der Effekt bleibt in der Höhe des Balkens. Deshalb wirkt P ausschließlich auf
 * Größen, die zur Seite gehen oder in der Zeit liegen:
 *
 * - `travelPx`  — wie weit ein Spritzer nach rechts schießt.
 * - `linePx`    — wie lang die Linie ist (flach, nicht tropfend).
 * - `jetCount`  — wie viele Linien gleichzeitig unterwegs sind.
 * - `durationS` — die Taktrate. `1.45 s / (1 + 0.5·P)`: streng monoton fallend,
 *                 **ohne untere Schranke**.
 * - `strength`  — Einfärbung der überlasteten Kante.
 * - `glowPeak`  — wie hell der gefüllte Balken **als Ganzes** aufleuchtet. Das
 *                 ist der tragende Kanal des Erfolgssignals: er ändert Fläche
 *                 und Kontrast, nicht eine Kantendicke. Ein wanderndes
 *                 Streifenmuster wäre zu schnell und zu ablenkend.
 * - `glowCycle` — bleibt bewusst **ruhig** (5,2 s → 3 s). Tempo trägt hier
 *                 kein Ausmaß, es würde nur aufdringlich.
 *
 * `travelPx` und `linePx` sind gedeckelt, weil der Streifen fest ist und ein
 * `overflow: hidden` sonst genau das Plateau erzeugen würde, das hier verboten
 * ist. Das Ausmaß trägt sichtbar die **Reichweite**, nicht die Taktrate. Oberhalb
 * der Travel-Grenze (P ≥ 2,5, r ≥ 5,66) tragen `linePx` (bis r ≈ 32) und
 * `jetCount` (bis r ≈ 45) weiter; erst jenseits davon bleibt `durationS` als
 * einzige ungedeckelte Größe.
 *
 * Animiert werden nur `transform` und `opacity`. Kein `requestAnimationFrame`.
 */
export const goalBurstStyle = (pressure: number): Record<string, string> => {
  const p = pressure
  // Das Aufleuchten des gefüllten Balkens.
  //
  // **Die Helligkeit trägt das Ausmaß**, nicht das Tempo: schneller hieße
  // aufdringlicher, und genau das soll es nicht sein.
  //
  // Basisterm 0,08: darunter ist der Hub knapp über dem Ziel auf einer
  // **hellen** Mitgliederfarbe nicht zu sehen. Die Steigung 0,075 hält den
  // Deckel bei r ≈ 7,6. Der Deckel bei 0,30 ist echt und wird nicht kaschiert —
  // er hält die Segmentfarben lesbar und ist ab P = 2,93 erreicht. Oberhalb
  // trägt die exakte `+N`-Zahl das Ausmaß; das sichtbare Signal trägt dann die
  // Tatsache „wir sind drüber", plus die feine Abstufung über die Spritzer.
  const glowPeak = Math.min(0.3, 0.08 + 0.075 * p)
  // Ein voller Atemzug (Auf **und** Ab, wegen `alternate` zwei Halbwellen)
  // dauert 5,2 s und geht nur sanft auf 3 s herunter — ruhig bleibt ruhig.
  const glowCycle = Math.max(3, 5.2 - 0.6 * p)
  return {
    '--pw-travel': `${Math.min(MAX_TRAVEL_PX, 6 + 4 * p).toFixed(2)}px`,
    '--pw-jet-len': `${Math.min(MAX_LINE_PX, 3 + 2 * p).toFixed(2)}px`,
    '--pw-burst-dur': `${(1.45 / (1 + 0.5 * p)).toFixed(3)}s`,
    '--pw-burst-strength': `${Math.min(1, 0.35 + 0.3 * p).toFixed(3)}`,
    // Auch die Spritzer werden kräftiger, nicht nur länger. Sie liegen
    // absolut in der Spur — ohne Beitrag zur Höhe.
    '--pw-jet-h': `${Math.min(4, 1.5 + 0.6 * p).toFixed(2)}px`,
    // Das Aufleuchten: Spitzenhelligkeit und Dauer **einer Halbwelle**.
    '--pw-glow-peak': `${glowPeak.toFixed(3)}`,
    '--pw-glow-half': `${(glowCycle / 2).toFixed(3)}s`,
  } as Record<string, string>
}

export interface BurstJet {
  key: string
  color: string
  /** Senkrechte Lage im Balken, in Prozent — deterministisch gestreut. */
  top: number
  /** Negative Phase in Vielfachen der Taktdauer; ersetzt jeden Zufall. */
  phase: number
}

/**
 * Die Spritzer selbst.
 *
 * Ihre Farben kommen aus **derselben** Quelle wie die Segmente
 * (`weeklyContributions[].color`) und werden reihum durchgezählt — bei zwei
 * Mitgliedern wechseln sich zwei Farben ab, bei einem blinkt es einfarbig, bei
 * dreien in drei Farben. Keine zweite Farbliste.
 *
 * Die Zahl der Linien wächst mit dem Druck (gedeckelt bei `MAX_JETS`, sonst
 * würde ein absurdes Ziel/Punkte-Verhältnis beliebig viele Knoten erzeugen).
 * Lage und Phase sind aus dem Index gerechnet: es wirkt gestreut, kommt aber
 * ohne Zufallszahl aus — auch nicht je Frame.
 */
export const burstJets = (
  goal: number,
  total: number,
  contributions: readonly WeeklyContribution[],
): BurstJet[] => {
  if (!isGoalOverflowing(goal, total)) return []
  const colors = contributions.map((entry) => entry.color)
  const palette = colors.length > 0 ? colors : ['var(--pw-accent)']
  const count = Math.min(MAX_JETS, 3 + Math.round(goalPressure(goal, total) * 1.2))
  const result: BurstJet[] = []
  for (let i = 0; i < count; i += 1) {
    result.push({
      key: `jet-${i}`,
      color: palette[i % palette.length],
      top: 12 + ((i * 37) % 76),
      phase: -((i * 0.37) % 1),
    })
  }
  return result
}
