import { useEffect, useState } from 'react';
import { apiAddBookmark, apiAddNote, apiCompleteLesson, apiLesson, apiNotes, apiQuizByChapter, apiQuizSubmit } from '../api';
import { dataSaver, enqueue, getToken } from '../auth';
import { t } from '../i18n';
import type { Lang, LessonDetail, QuizDetail, QuizResult } from '../types';

export default function LessonPage({ lang, go, lessonId }: { lang: Lang; go: (p: string, id?: number) => void; lessonId: number }) {
  const [lesson, setLesson] = useState<LessonDetail | null>(null);
  const [done, setDone] = useState(false);
  const [xpMsg, setXpMsg] = useState('');
  const [notes, setNotes] = useState<{ id: number; body: string }[]>([]);
  const [noteText, setNoteText] = useState('');
  const [showQuiz, setShowQuiz] = useState(false);
  const [quiz, setQuiz] = useState<QuizDetail | null>(null);
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const saver = dataSaver();

  useEffect(() => {
    setLocked(false);
    apiLesson(lessonId, lang).then((l) => {
      setLesson(l);
      setDone(l.completed);
    }).catch((e) => {
      // 401/403 is the sign-in wall, not a failure: no retry gets past it,
      // so the page has to ask for a login instead of "try again".
      const status = (e as { status?: number }).status;
      setLocked(status === 401 || status === 403);
      setError(String(e));
    });
    if (getToken()) apiNotes(lessonId).then(setNotes).catch(() => {});
  }, [lessonId, lang]);

  const complete = async () => {
    if (!getToken()) {
      setXpMsg(t('loginToSaveProgress', lang));
      return;
    }
    try {
      if (navigator.onLine) {
        const r = await apiCompleteLesson(lessonId, lesson?.duration_min ?? 10);
        setXpMsg(`+${r.xp} XP · 🔥 ${r.streak_days}`);
      } else {
        const saved = enqueue({ kind: 'lesson_complete', lesson_id: lessonId, payload: { minutes: lesson?.duration_min ?? 10 } });
        if (!saved) { setXpMsg(t('loginToSaveProgress', lang)); return; }
        setXpMsg(t('savedProgressOffline', lang));
      }
      setDone(true);
    } catch (e) { setError(String(e)); }
  };

  const startQuiz = async () => {
    if (!lesson?.chapter_id) return;
    const q = await apiQuizByChapter(lesson.chapter_id, lang).catch(() => null);
    if (!q) { setError('No quiz for this chapter yet.'); return; }
    setQuiz(q);
    setShowQuiz(true);
  };

  const addNote = async () => {
    if (!noteText.trim() || !getToken()) return;
    setError('');
    try {
      const n = await apiAddNote(lessonId, noteText.trim());
      setNotes([...notes, { id: n.id, body: noteText.trim() }]);
      setNoteText('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const bookmark = async () => {
    setError('');
    try {
      await apiAddBookmark(lessonId);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (error && !lesson && locked) {
    return (
      <div className="card empty-state">
        <div className="icon">🔒</div>
        <p>{t('loginToOpenLesson', lang)}</p>
        <a className="btn" href="/login/student">{t('login', lang)}</a>
      </div>
    );
  }
  if (error && !lesson) return <p className="error">{t('errorLoad', lang)}</p>;
  if (!lesson) return <div><div className="skeleton" style={{ width: '40%' }} /><div className="skeleton" style={{ height: 120 }} /><div className="skeleton" /></div>;

  return (
    <div className="lesson-workspace">
      <main className="lesson-main">
        <button className="btn ghost small" onClick={() => lesson.course_id ? go('course', lesson.course_id) : go('courses')}>← {t('back', lang)}</button>

        <div className="card lesson-video-card">
        <h1>{lesson.title}</h1>
        <div style={{ margin: '6px 0' }}>
          <span className="badge gray">{lesson.type}</span>
          <span className="badge">⏱ {lesson.duration_min} min</span>
          <span className="badge orange">📶 ~{lesson.estimate_mb} MB</span>
          {done && <span className="badge green">✓ {t('completed', lang)}</span>}
        </div>

        {/* Video: only load on tap in data-saver mode */}
        {lesson.video_url && (
          saver ? (
            <a className="btn ghost" href={lesson.video_url} target="_blank" rel="noreferrer" style={{ marginBottom: 10 }}>
              🎬 {saver ? 'Load video (~' + lesson.estimate_mb + ' MB)' : 'Watch video'}
            </a>
          ) : (
            <div className="lesson-poster-wrap">
              <img className="lesson-poster" src="/images/gramshiksha-math-lesson.jpg" alt="Teacher introducing a mathematics lesson" />
              <span className="lesson-poster-controls">▶ 4:32 / 5:00</span>
              <span className="lesson-poster-links">🎬 <a href={lesson.video_url} target="_blank" rel="noreferrer">open video</a>
              {lesson.video_url_low && <> · <a href={lesson.video_url_low} target="_blank" rel="noreferrer" style={{ color: '#93C5FD' }}>240p</a></>}
              </span>
            </div>
          )
        )}

        <p style={{ whiteSpace: 'pre-line', lineHeight: 1.8 }}>{lesson.body}</p>

        {lesson.audio_url && <audio controls src={lesson.audio_url} style={{ width: '100%' }} />}

        <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
          {!done && <button className="btn" onClick={complete}>✓ {t('markComplete', lang)}</button>}
          {lesson.questions.length > 0 && !showQuiz && <button className="btn accent" onClick={startQuiz}>✏️ Practice</button>}
          {getToken() && <button className="btn ghost" onClick={() => void bookmark()}>🔖 {t('bookmark', lang)}</button>}
        </div>
        {xpMsg && <p className="success">⚡ {xpMsg}</p>}
        {error && <p className="error">{error}</p>}
        </div>

        {/* Inline practice questions */}
        {showQuiz && quiz && (
          <InlineQuiz lang={lang} quiz={quiz} onDone={(r) => setQuizResult(r)} result={quizResult} />
        )}
      </main>

      <aside className="lesson-sidebar">
        <div className="card lesson-notes-card">
          <div className="lesson-tabs"><strong>Notes</strong><span>Transcript</span><span>Download</span><span>Discussion</span></div>
          <h3>📝 {t('myNotes', lang)}</h3>
          {notes.map((n) => <p key={n.id} style={{ borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>{n.body}</p>)}
          {getToken() ? (
            <>
              <textarea value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder={t('addNote', lang)} />
              <button className="btn small" style={{ marginTop: 8 }} disabled={!noteText.trim()} onClick={addNote}>{t('addNote', lang)}</button>
            </>
          ) : <p className="muted">Log in to save notes.</p>}
        </div>
        <div className="card key-points-card"><h3>Key points</h3><ul><li>Review the lesson explanation carefully.</li><li>Use Practice to check your understanding.</li><li>Bookmark this lesson for revision.</li></ul></div>
      </aside>
    </div>
  );
}

function InlineQuiz({ lang, quiz, onDone, result }: {
  lang: Lang; quiz: QuizDetail; onDone: (r: QuizResult) => void; result: QuizResult | null;
}) {
  const [answers, setAnswers] = useState<Record<number, unknown>>({});
  const [startedAt] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await apiQuizSubmit(quiz.id, quiz.questions.map((q) => ({ question_id: q.id, answer: answers[q.id] ?? null })),
        Math.round((Date.now() - startedAt) / 1000));
      onDone(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  };

  return (
    <div className="card">
      <h3>✏️ {quiz.title}</h3>
      {quiz.questions.map((q, qi) => {
        const res = result?.per_question[qi];
        return (
          <div key={q.id} style={{ marginBottom: 18 }}>
            <strong>{qi + 1}. {q.prompt}</strong>
            {(q.type === 'fill') ? (
              <input style={{ marginTop: 8 }} placeholder="Answer"
                disabled={!!result}
                onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} />
            ) : (
              <>
                {q.type === 'multi' && !result && (
                  <p className="muted" style={{ margin: '6px 0 0' }}>{t('selectAll', lang)}</p>
                )}
                <div role="group" aria-label={q.prompt}>
                {q.options.map((o, oi) => {
                  const cur = answers[q.id];
                  const picked: number[] = q.type === 'multi' && Array.isArray(cur) ? cur : [];
                  const isPicked = q.type === 'multi' ? picked.includes(oi) : cur === oi;
                  let cls = 'opt';
                  if (!result && isPicked) cls += ' selected';
                  if (result && res) {
                    const correctArr = Array.isArray(res.correct_answer) ? res.correct_answer : [res.correct_answer];
                    if (correctArr.includes(oi)) cls += ' correct';
                    else if (isPicked) cls += ' wrong';
                  }
                  return (
                    <button key={oi} type="button" className={cls} aria-pressed={isPicked} disabled={!!result} onClick={() => {
                      if (result) return;
                      if (q.type === 'multi') {
                        setAnswers({ ...answers, [q.id]: picked.includes(oi) ? picked.filter((x) => x !== oi) : [...picked, oi] });
                      } else {
                        setAnswers({ ...answers, [q.id]: oi });
                      }
                    }}>
                      {String.fromCharCode(65 + oi)}. {o}
                    </button>
                  );
                })}
                </div>
              </>
            )}
            {result && res && <p className="explanation muted">{res.correct ? '✅' : '❌'} {res.explanation}</p>}
          </div>
        );
      })}
      {error && <p className="error" role="alert">{error}</p>}
      {!result ? (
        <button className="btn" disabled={busy || Object.keys(answers).length < quiz.questions.length} onClick={submit}>
          {t('submit', lang)}
        </button>
      ) : (
        <div className="scorebox" style={{ textAlign: 'center', background: '#F0FDF4', borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 32, fontWeight: 800, color: 'var(--success)' }}>{result.percentage}%</div>
          <div className="muted">⏱ {Math.round(result.time_taken_s / 60)} min {t('yourScore', lang)}</div>
        </div>
      )}
    </div>
  );
}
