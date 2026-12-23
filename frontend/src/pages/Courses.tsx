import { useEffect, useState } from 'react';
import { apiAvailability, apiBoards, apiCourses, apiSubjects } from '../api';
import StreamPicker, { streamName } from '../components/StreamPicker';
import AdSlot from '../components/AdSlot';
import { pick, t } from '../i18n';
import { takeCoursesPref } from '../prefs';
import type { AvailabilityStream, Course, Lang, Subject } from '../types';

const GRADES = Array.from({ length: 12 }, (_, i) => i + 1);

/** Opens pre-filtered when the explore hub sent a subject here (takeCoursesPref);
 * otherwise starts at "all of everything" like before. */
export default function Courses({ lang, go }: { lang: Lang; go: (p: string, id?: number) => void }) {
  const pref = takeCoursesPref();
  const [grade, setGrade] = useState<number | ''>(pref?.grade ?? '');
  const [board, setBoard] = useState<string>(pref?.board ?? '');
  const [subjectId, setSubjectId] = useState<number | ''>(pref?.subjectId ?? '');
  const [difficulty, setDifficulty] = useState('');
  const [sort, setSort] = useState('popular');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [boards, setBoards] = useState<{ id: number; name: string }[]>([]);
  const [streams, setStreams] = useState<AvailabilityStream[]>([]);
  const [stream, setStream] = useState<string>(pref?.stream ?? '');
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => { apiBoards().then(setBoards).catch(() => {}); }, []);
  useEffect(() => {
    if (grade && board) apiSubjects(Number(grade), board).then(setSubjects).catch(() => setSubjects([]));
    else setSubjects([]);
  }, [grade, board]);
  useEffect(() => {
    // Stream lanes only exist for 11-12 with a board picked; anything else
    // clears the lane so it can never filter everything out.
    if (grade && Number(grade) >= 11 && board) {
      apiAvailability(board, Number(grade)).then((a) => {
        setStreams(a.streams);
        setStream((s) => (s && a.streams.some((x) => x.code === s)) ? s : '');
      }).catch(() => setStreams([]));
    } else {
      setStreams([]);
      setStream('');
    }
  }, [grade, board]);

  useEffect(() => {
    setLoading(true); setError('');
    apiCourses({
      class_grade: grade || null, board: board || null,
      subject_id: subjectId || null, difficulty: difficulty || null, sort,
      stream: stream || null,
    }).then((r) => setCourses(r.items)).catch((e) => setError(String(e))).finally(() => setLoading(false));
  }, [grade, board, subjectId, difficulty, sort, stream]);

  return (
    <div>
      <h1>{t('courses', lang)}</h1>
      <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
        <select value={grade} onChange={(e) => { setGrade(e.target.value ? Number(e.target.value) : ''); setSubjectId(''); }} aria-label="Class">
          <option value="">{t('classes', lang)}: all</option>
          {GRADES.map((g) => <option key={g} value={g}>Class {g}</option>)}
        </select>
        <select value={board} onChange={(e) => { setBoard(e.target.value); setSubjectId(''); }} aria-label="Board">
          <option value="">Board: all</option>
          {boards.map((b) => <option key={b.id} value={b.name}>{b.name}</option>)}
        </select>
        <select value={subjectId} onChange={(e) => setSubjectId(e.target.value ? Number(e.target.value) : '')} aria-label="Subject" disabled={!subjects.length}>
          <option value="">Subject: all</option>
          {subjects.filter((s) => !stream || !s.stream || s.stream === stream).map((s) => <option key={s.id} value={s.id}>{pick(lang, s.name_en, s.name_hi, s.name_mr)}</option>)}
        </select>
        <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Difficulty">
          <option value="">Level: all</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="popular">Popular</option>
          <option value="newest">Newest</option>
          <option value="rating">Highest rated</option>
          <option value="shortest">Shortest</option>
          <option value="longest">Longest</option>
        </select>
      </div>
      <StreamPicker lang={lang} streams={streams} value={stream} onChange={setStream} />

      {loading && <div><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></div>}
      {error && <p className="error">{t('errorLoad', lang)}</p>}
      {!loading && !error && courses.length === 0 && (
        <div className="empty-state"><div className="icon">🔍</div><p>No courses found for this filter.</p></div>
      )}

      <div className="grid-cards">
        {courses.map((c) => (
          <CourseCard key={c.id} course={c} lang={lang} onOpen={(id) => go('course', id)} />
        ))}
      </div>
      <AdSlot />
    </div>
  );
}

/** One catalogue card. It is a real link so a course can be reached by
 *  keyboard, opened in a new tab and followed by a crawler; a plain click
 *  still goes through the in-app router. The rating is only shown once it
 *  has ratings behind it: the seed data carries stars with a count of zero. */
export function CourseCard({ course: c, lang, onOpen }: { course: Course; lang: Lang; onOpen: (id: number) => void }) {
  const title = pick(lang, c.title_en, c.title_hi, c.title_mr);
  return (
    <a className="card course-card" href={`/course/${c.id}`}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        onOpen(c.id);
      }}>
      <div className="thumb" style={{ background: c.thumb_color }} aria-hidden="true">{title.charAt(0)}</div>
      <strong>{title}</strong>
      <div className="muted" style={{ margin: '4px 0 8px' }}>
        Class {c.class_grade} · {c.board}
      </div>
      <div>
        <span className="badge">{c.difficulty}</span>
        {c.stream && <span className="badge gray">{streamName(c.stream, lang)}</span>}
        <span className="badge gray">⏱ {Math.round(c.duration_min / 60)}h</span>
        {c.ratings_count > 0 && <span className="badge orange">★ {c.rating}</span>}
      </div>
      <div className="muted" style={{ marginTop: 8 }}>
        {c.students_count > 0 ? <>👥 {c.students_count} {t('students', lang)}</> : <>🆕 {t('newCourse', lang)}</>}
      </div>
    </a>
  );
}
