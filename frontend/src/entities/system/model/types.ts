export interface Stats {
  problems: number;
  solutions: number;
  tags: number;
}
export interface Health {
  llm_provider: string;
  embedding_provider: string;
  llm_configured: boolean;
}
