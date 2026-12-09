import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { friendlyDbError } from '@/features/projects/api'
import type { ChecklistTemplate } from '../types'

/** "Item one\n\n  Item two " -> ["Item one", "Item two"] */
export function parseItems(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)]|\[[ xX]?\])\s*/, '').trim())
    .filter(Boolean)
    .map((l) => l.slice(0, 300))
    .slice(0, 200)
}

async function replaceItems(templateId: string, titles: string[]) {
  const del = await supabase.from('template_items').delete().eq('template_id', templateId)
  if (del.error) throw friendlyDbError(del.error)
  if (!titles.length) return
  const ins = await supabase.from('template_items').insert(titles.map((title, i) => ({ template_id: templateId, title, position: i + 1 })))
  if (ins.error) throw friendlyDbError(ins.error)
}

function useRefresh() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: ['tool', 'checklist_templates'] })
    void qc.invalidateQueries({ queryKey: ['tool', 'template_items'] })
  }
}

/** Create or update a template together with its ordered items. */
export function useSaveTemplate() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async ({ id, name, description, items }: { id?: string; name: string; description: string; items: string[] }) => {
      const res = id
        ? await supabase.from('checklist_templates').update({ name, description }).eq('id', id).select().single()
        : await supabase.from('checklist_templates').insert({ name, description }).select().single()
      if (res.error) throw friendlyDbError(res.error)
      const template = res.data as ChecklistTemplate
      await replaceItems(template.id, items)
      return template
    },
    onSettled: refresh,
  })
}

export function useApplyTemplate(projectId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (templateId: string): Promise<number> => {
      const { data, error } = await supabase.rpc('apply_template', { p_template: templateId, p_project: projectId })
      if (error) throw friendlyDbError(error)
      return Number(data ?? 0)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'] })
      void qc.invalidateQueries({ queryKey: ['activity'] })
    },
  })
}
