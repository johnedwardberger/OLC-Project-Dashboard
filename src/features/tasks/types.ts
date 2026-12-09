export type TaskStatus = 'todo' | 'doing' | 'blocked' | 'done'
export type TaskPriority = 'low' | 'med' | 'high'

export interface Task {
  id: string
  project_id: string
  title: string
  description: string
  assignee: string | null
  start_date: string | null
  due_date: string | null
  status: TaskStatus
  status_changed_at: string
  priority: TaskPriority
  sort_order: number
  milestone_id: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
  created_by: string | null
}

export type TaskInput = Pick<Task, 'project_id' | 'title'> &
  Partial<Pick<Task, 'description' | 'assignee' | 'start_date' | 'due_date' | 'status' | 'priority' | 'sort_order' | 'milestone_id'>>

export type TaskPatch = Partial<
  Pick<Task, 'project_id' | 'title' | 'description' | 'assignee' | 'start_date' | 'due_date' | 'status' | 'priority' | 'sort_order' | 'milestone_id'>
>
