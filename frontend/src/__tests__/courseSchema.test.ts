import { describe, expect, it } from 'vitest';
import { courseSchema } from '../../scripts/course-schema.mjs';

const course = {
  title_en: 'Physics — Class 11 (CBSE)',
  desc_en: 'Complete Physics course for Class 11 (CBSE).',
  class_grade: 11,
  board: 'CBSE',
  duration_min: 380,
};

describe('course structured data', () => {
  it('describes a free online course published by the site organization', () => {
    const schema = courseSchema(course, 'https://gramshiksha-academy.vercel.app/course/21');

    expect(schema).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Course',
      name: 'Physics — Class 11 (CBSE)',
      url: 'https://gramshiksha-academy.vercel.app/course/21',
      educationalLevel: 'Class 11 · CBSE',
      provider: {
        '@type': 'EducationalOrganization',
        sameAs: ['https://gramshiksha-academy.vercel.app/#organization',
          'https://github.com/demolished-lab/gramshiksha'],
      },
      hasCourseInstance: { courseMode: 'online', courseWorkload: 'PT6H' },
      offers: { price: '0', priceCurrency: 'INR' },
    });
  });

  it('omits the workload when the duration is unknown', () => {
    const schema = courseSchema({ ...course, duration_min: 0 }, 'https://example.in/course/1');
    expect(schema).not.toHaveProperty('hasCourseInstance');
  });
});
