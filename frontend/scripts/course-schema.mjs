/**
 * Course structured data, shared by the static build (one page per course)
 * and the SPA. The route-level SEO pass drops any JSON-LD it does not know
 * about when the app boots, so CourseDetail re-applies this block once the
 * course has loaded. Keeping the shape here means a crawler and a shared
 * link preview are never told two different things about the same course.
 */
export function courseSchema(course, url) {
  const minutes = Number(course.duration_min) || 0;
  const site = new URL(url).origin;
  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.title_en,
    description: course.desc_en,
    url,
    provider: {
      '@type': 'EducationalOrganization',
      name: 'GramShiksha Academy',
      sameAs: [`${site}/#organization`, 'https://github.com/demolished-lab/gramshiksha'],
    },
    educationalLevel: `Class ${course.class_grade} · ${course.board}`,
    inLanguage: ['en', 'hi', 'mr'],
    ...(minutes > 0 && {
      hasCourseInstance: {
        '@type': 'CourseInstance',
        courseMode: 'online',
        courseWorkload: `PT${Math.max(1, Math.round(minutes / 60))}H`,
      },
    }),
    offers: { '@type': 'Offer', category: 'Free', price: '0', priceCurrency: 'INR' },
  };
}
