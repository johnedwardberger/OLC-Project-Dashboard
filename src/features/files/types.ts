export interface ProjectFile {
  id: string
  project_id: string
  storage_path: string
  name: string
  size: number
  mime: string
  uploaded_by: string | null
  created_at: string
  updated_at: string
}
