import { findItem } from '../library/catalogue'
import type { PlanItem } from './store'

/** Exercises counted in seconds instead of repetitions. */
export const isHold = (id: string) => ['plank', 'yoga'].includes(findItem(id)?.tracker?.exercise ?? '') || findItem(id)?.category === 'flexibility'
export const planItem = (exerciseId: string): PlanItem => ({ exerciseId, sets: 2, reps: isHold(exerciseId) ? null : 10, holdSeconds: isHold(exerciseId) ? 20 : null, daysPerWeek: 3, notes: '' })
