import type { SupabaseClient } from '@supabase/supabase-js'
import { newId } from '../../lib/ids'
import { check, Collection } from '../account/collection'

export interface PlanItem { exerciseId: string; sets: number | null; reps: number | null; holdSeconds: number | null; daysPerWeek: number | null; notes: string }
export interface Plan {
  id: string
  patientId: string | null
  title: string
  notes: string
  /** clinician = written by a connected, verified physiotherapist. */
  source: 'self' | 'suggestion' | 'clinician'
  status: 'draft' | 'active' | 'archived'
  items: PlanItem[]
  /** Filled by the server only, when a verified physiotherapist really approved this exact plan. */
  approval: { name: string; at: string; note: string } | null
  createdAt: string
}

export const newPlan = (p: Partial<Plan>): Plan => ({ id: newId(), patientId: null, title: '', notes: '', source: 'self', status: 'active', items: [], approval: null, createdAt: new Date().toISOString(), ...p })

interface PlanRow { id: string; patient_id: string; title: string; notes: string; source: Plan['source']; status: Plan['status']; approver_name: string | null; approved_at: string | null; approval_note: string | null; created_at: string }
interface ItemRow { plan_id: string; exercise_id: string; position: number; sets: number | null; reps: number | null; hold_seconds: number | null; days_per_week: number | null; notes: string }

/** Saves a plan. Safe to repeat: the exercises are replaced as a whole. */
export async function savePlan(c: SupabaseClient, uid: string, patientId: string, p: Plan) {
  check(await c.from('exercise_plans').upsert({ id: p.id, patient_id: patientId, created_by: uid, source: p.source, title: p.title, notes: p.notes }, { onConflict: 'id', ignoreDuplicates: true }))
  check(await c.from('exercise_plans').update({ title: p.title, notes: p.notes, status: p.status }).eq('id', p.id))
  check(await c.from('plan_exercises').delete().eq('plan_id', p.id))
  if (p.items.length) {
    check(await c.from('plan_exercises').insert(p.items.map((i, n): ItemRow => ({ plan_id: p.id, exercise_id: i.exerciseId, position: n + 1, sets: i.sets, reps: i.reps, hold_seconds: i.holdSeconds, days_per_week: i.daysPerWeek, notes: i.notes }))))
  }
}

export async function loadPlans(c: SupabaseClient, patientId: string): Promise<Plan[]> {
  const rows = (check(await c.from('exercise_plans').select('id,patient_id,title,notes,source,status,approver_name,approved_at,approval_note,created_at').eq('patient_id', patientId).order('created_at', { ascending: false }).limit(100)).data ?? []) as PlanRow[]
  if (!rows.length) return []
  const items = (check(await c.from('plan_exercises').select('plan_id,exercise_id,position,sets,reps,hold_seconds,days_per_week,notes').in('plan_id', rows.map((r) => r.id)).order('position')).data ?? []) as ItemRow[]
  return rows.map((r) => ({
    id: r.id, patientId: r.patient_id, title: r.title, notes: r.notes, source: r.source, status: r.status, createdAt: r.created_at,
    approval: r.approved_at ? { name: r.approver_name ?? '', at: r.approved_at, note: r.approval_note ?? '' } : null,
    items: items.filter((i) => i.plan_id === r.id).map((i) => ({ exerciseId: i.exercise_id, sets: i.sets, reps: i.reps, holdSeconds: i.hold_seconds, daysPerWeek: i.days_per_week, notes: i.notes })),
  }))
}

export const plans = new Collection<Plan>(
  'moveguard.plans.v1',
  {
    upload: (c, uid, p) => savePlan(c, uid, uid, p),
    remove: async (c, id) => {
      check(await c.from('exercise_plans').delete().eq('id', id))
    },
    download: async (c, uid) => {
      const items = await loadPlans(c, uid)
      return { items, complete: items.length < 100 }
    },
  },
  (p) => p.createdAt,
)
