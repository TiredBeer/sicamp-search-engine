export interface Job {
  id: string;
  kind: string;
  status: string;
  completed: number;
  total: number;
  error: string | null;
  result: { solutions_added?: number; promoted_tags?: string[] };
  created_at: string;
}
