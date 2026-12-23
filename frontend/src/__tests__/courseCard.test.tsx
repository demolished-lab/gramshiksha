/**
 * A course card used to be a div with an onClick: unreachable by keyboard and
 * invisible to a crawler. It is now a link, and it no longer shows a star
 * rating that has no ratings behind it.
 */
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { CourseCard } from '../pages/Courses';
import type { Course } from '../types';

const course: Course = {
  id: 21, slug: 'g11-cbse-physics-course',
  title_en: 'Physics — Class 11 (CBSE)', title_hi: 'भौतिकी — कक्षा 11 (CBSE)',
  title_mr: 'भौतिकशास्त्र — इयत्ता ११ (सीबीएसई)',
  desc_en: 'Complete Physics course for Class 11 (CBSE).', desc_hi: 'कक्षा 11 का पूरा Physics कोर्स।',
  desc_mr: 'इयत्ता 11 साठी संपूर्ण Physics कोर्स.',
  board: 'CBSE', class_grade: 11, subject_id: 172, lang: 'en', difficulty: 'hard', duration_min: 380,
  rating: 4.4, ratings_count: 0, students_count: 210, is_free: true, thumb_color: '#2563EB', teacher_id: null,
};

const render = (patch: Partial<Course> = {}, lang: 'en' | 'hi' | 'mr' = 'en') =>
  renderToString(<CourseCard course={{ ...course, ...patch }} lang={lang} onOpen={vi.fn()} />);

describe('course card', () => {
  it('is a real link to the course page', () => {
    const html = render();
    expect(html).toContain('href="/course/21"');
    expect(html).toContain('Physics — Class 11 (CBSE)');
  });

  it('hides a rating that nobody has given', () => {
    expect(render({ rating: 4.4, ratings_count: 0 })).not.toContain('★');
    expect(render({ rating: 4.4, ratings_count: 12 })).toMatch(/★.*4\.4/);
  });

  it('shows a learner count only when there are learners', () => {
    expect(render({ students_count: 210 })).toMatch(/210.*Students/);
    const fresh = render({ students_count: 0 });
    expect(fresh).toContain('🆕');
    expect(fresh).not.toContain('Students');
  });

  it('uses the title of the selected language', () => {
    expect(render({}, 'hi')).toContain('भौतिकी — कक्षा 11 (CBSE)');
  });
});
