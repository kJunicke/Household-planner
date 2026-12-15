// Kategorien-Datenschicht der Listen, gemeinsam für Einkauf, Packliste und
// To-do: wartende Kategorie-Mutationen ausführen, die optimistische
// `temp_`-Zeile nach dem Sync gegen die echte tauschen und Realtime-Ereignisse
// der Kategorientabelle einarbeiten. Je Store eine Instanz, nur die Tabelle
// unterscheidet sich.
//
// Was sich zwischen den Listen bewusst unterscheidet (Umbenennen mit
// Verschmelzen, Löschen mit Einträgen, Vorschläge), bleibt in den Stores.
// Einträge zeigen über den Namen auf ihre Kategorie (ADR-0004); deshalb gibt
// es hier keine Item-Mutationen.

import type { Ref } from 'vue'
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js'
import type { CategoryRow } from '@/types/CategoryRow'
import type { PendingMutation } from '@/types/PendingMutation'
import type { MutationQueue } from './mutationQueue'
import { withStatus } from './networkError'
import { replaceTempRow } from './listCategories'
import { supabase } from './supabase'

export interface ListCategorySyncOptions {
  /** Kategorientabelle, z. B. 'shopping_categories'. */
  table: string
  categories: Ref<CategoryRow[]>
  queue: Pick<MutationQueue, 'rewrite'>
  /** Haushalt, in den ein Anlegen schreibt; gelesen erst beim Schreiben. */
  householdId: () => string
}

type CategoryPayload = RealtimePostgresChangesPayload<Record<string, unknown>>

export function createListCategorySync(opts: ListCategorySyncOptions) {
  const { table, categories, queue } = opts

  /**
   * Nach dem Sync die optimistische Kategorienzeile durch die echte ersetzen
   * und alle noch wartenden Mutationen auf die neue ID umbiegen.
   *
   * Der Name bleibt der lokale: offline anlegen ("Bad") und sofort
   * umbenennen ("Badezimmer") erzeugt ein `update`, das noch in der
   * Warteschlange wartet, während der Server hier mit dem alten Namen
   * ("Bad") antwortet. Übernähmen wir `real.name`, würde die Zeile kurz
   * auf "Bad" zurückspringen, bis das wartende Update durchläuft — und so
   * bleiben, wenn der Sync vor dem wartenden Update abreißt. Die Einträge
   * tragen aber schon "Badezimmer".
   *
   * Gibt es die temp-Zeile lokal nicht mehr, hat der Nutzer sie offline
   * schon wieder gelöscht — das `delete` wartet noch in der Warteschlange,
   * weil es erst nach diesem `create` drankommt. Dann darf die echte Zeile
   * nicht in `categories` landen (sie wäre sofort wieder sichtbar, bis der
   * nächste Neuabgleich sie entfernt); nur die Warteschlange wird umgebogen,
   * damit das wartende `delete` die echte ID statt der temp-ID trifft.
   */
  const reconcileTempCategory = (tempId: string, real: CategoryRow) => {
    const next = replaceTempRow(categories.value, tempId, real)
    if (next) categories.value = next

    queue.rewrite((m) => {
      if (m.payload.categoryId === tempId) m.payload.categoryId = real.category_id
    })
  }

  /**
   * Kategorien-Mutationen. Ein Verstoß gegen die Namens-Eindeutigkeit gilt als
   * Erfolg: Es gibt die Kategorie bereits (zweites Gerät, doppelter Offline-Sync),
   * also still mit der bestehenden Zeile verschmelzen statt zu meckern.
   */
  const processCategoryMutation = async (m: PendingMutation): Promise<boolean> => {
    const { categoryId, tempCategoryId } = m.payload

    if (m.operation === 'create') {
      const listId = m.payload.listId!
      const name = m.payload.name!
      const { data, error, status } = await supabase
        .from(table)
        .insert({
          household_id: opts.householdId(),
          list_id: listId,
          name,
          sort_order: m.payload.sortOrder ?? 0,
        })
        .select()
        .single()

      if (error) {
        if (error.code !== '23505') throw withStatus(error, status)
        const { data: existing } = await supabase
          .from(table)
          .select('*')
          .eq('list_id', listId)
          .ilike('name', name)
          .single()
        if (existing && tempCategoryId) reconcileTempCategory(tempCategoryId, existing)
        return true
      }

      if (tempCategoryId && data) reconcileTempCategory(tempCategoryId, data)
      return true
    }

    if (m.operation === 'update') {
      const { error, status } = await supabase
        .from(table)
        .update(m.payload.updates!)
        .eq('category_id', categoryId!)
      if (error && error.code !== '23505') throw withStatus(error, status)
      if (error) {
        // Der neue Name gehört schon einer anderen Zeile dieser Liste:
        // verschmelzen. Die Einträge folgen dem Namen über ihre eigenen
        // wartenden Mutationen; die umbenannte Zeile bliebe sonst auf dem
        // Server unter dem alten Namen stehen und käme beim Neuabgleich als
        // leere Kategorie zurück.
        const { error: deleteError, status: deleteStatus } = await supabase
          .from(table)
          .delete()
          .eq('category_id', categoryId!)
        if (deleteError) throw withStatus(deleteError, deleteStatus)
        categories.value = categories.value.filter((c) => c.category_id !== categoryId)
      }
      return true
    }

    const { error, status } = await supabase.from(table).delete().eq('category_id', categoryId!)
    if (error) throw withStatus(error, status)
    return true
  }

  /** Realtime INSERT/UPDATE der Kategorientabelle (gefiltertes Abo über household_id). */
  const applyRealtimeChange = (payload: CategoryPayload) => {
    if (payload.eventType === 'INSERT') {
      const row = payload.new as unknown as CategoryRow
      if (!categories.value.some((c) => c.category_id === row.category_id)) {
        categories.value.push(row)
      }
    }
    if (payload.eventType === 'UPDATE') {
      const row = payload.new as unknown as CategoryRow
      const idx = categories.value.findIndex((c) => c.category_id === row.category_id)
      if (idx !== -1) categories.value[idx] = row
    }
  }

  /**
   * Realtime DELETE über ein eigenes, ungefiltertes Abo: das alte Zeilenbild
   * trägt nur den Primärschlüssel. Ein DELETE aus einem anderen Haushalt
   * trifft lokal keine ID und ändert nichts.
   */
  const applyRealtimeDelete = (payload: CategoryPayload) => {
    const row = payload.old as Pick<CategoryRow, 'category_id'>
    categories.value = categories.value.filter((c) => c.category_id !== row.category_id)
  }

  return { processCategoryMutation, applyRealtimeChange, applyRealtimeDelete }
}
