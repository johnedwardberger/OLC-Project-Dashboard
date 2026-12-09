import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export interface Person {
  id: string
  display_name: string
  email: string
  status: 'active' | 'deactivated'
  avatar_initials: string | null
}

export const peopleKey = ['people'] as const

/** Everyone who has a login, for lead pickers and "who did this" labels. */
export function usePeople() {
  return useQuery({
    queryKey: peopleKey,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Person[]> => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, display_name, email, status, avatar_initials')
        .order('display_name')
      if (error) throw new Error(error.message)
      return data as Person[]
    },
  })
}

/** A name for a person id. Deleted users read as "Former user". */
export function personName(people: Person[] | undefined, id: string | null | undefined, fallback = 'Former user'): string {
  if (!id) return fallback
  const p = people?.find((x) => x.id === id)
  if (!p) return people ? 'Former user' : ''
  return p.display_name || p.email
}
