import { label, useT, type T } from '../../i18n'
import { findItem, type CatalogueItem } from './catalogue'

/** Name of a library exercise: translated for the camera exercises and poses, English for the rest. */
export function itemName(t: T, id: string): string {
  const item = findItem(id)
  if (item?.tracker?.pose) return label(t, 'pose', item.tracker.pose)
  return label(t, 'ex', id) !== id.replace(/[_-]/g, ' ') ? label(t, 'ex', id) : (item?.name ?? id)
}
export function useItemName() {
  const t = useT()
  return (id: string) => itemName(t, id)
}
/** Opens the camera for tracked exercises and the write-down form for the rest. */
export const trackLink = (c: CatalogueItem) => (c.tracker ? `/workout/${c.tracker.exercise}/preview${c.tracker.pose ? `?pose=${c.tracker.pose}` : ''}` : `/workout/log?exercise=${c.id}`)
