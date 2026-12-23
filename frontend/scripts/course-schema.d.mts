/** The course fields courseSchema() reads; the app's Course type has more. */
export interface SeoCourse {
  title_en: string;
  desc_en: string;
  class_grade: number;
  board: string;
  duration_min?: number;
}

export function courseSchema(course: SeoCourse, url: string): Record<string, unknown>;
