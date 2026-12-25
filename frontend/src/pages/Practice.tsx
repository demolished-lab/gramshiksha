import { useEffect, useState } from 'react';
import { apiBoards, apiPracticeAnswer, apiPracticeQuestions, apiSubjects, apiWeakTopics } from '../api';
import { getToken, enqueue } from '../auth';
import { pick, t } from '../i18n';
import AdSlot from '../components/AdSlot';
import type { Lang, Question, Subject, WeakTopics } from '../types';

const GRADES = Array.from({ length: 12 }, (_, i) => i + 1);

export default function Practice({ lang }: { lang: Lang }) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [idx, setIdx] = useState(0);
  const [feedback, setFeedback] = useState<{ correct: boolean; explanation: string; needsLogin?: boolean } | null>(null);
  const [chosen, setChosen] = useState<unknown>(null);
  const [fillText, setFillText] = useState('');
  const [stats, setStats] = useState({ attempted: 0, correct: 0 });
  const [weak, setWeak] = useState<WeakTopics | null>(null);
  const [difficulty, setDifficulty] = useState('');
  // Class / board / subject scope. The backend has always accepted these;
  // without them every learner got the same mixed set, so a Class 1 child
  // could be asked about cell organelles.
  const [scope, setScope] = useState({ grade: '', board: '', subject: '' });
  const [boards, setBoards] = useState<{ id: number; name: string }[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [error, setError] = useState('');
  // An empty question set is a valid answer, not a permanent skeleton. Keep
  // loading separate from the error so a class with no questions gets a way
  // out instead of an endless shimmer.
  const [loading, setLoading] = useState(true);
  const [flagged, setFlagged] = useState<number[]>([]);
  const [answered, setAnswered] = useState<number[]>([]);

  const load = (diff: string, next = scope) => {
    setQuestions([]); setIdx(0); setFeedback(null); setChosen(null);
    setFlagged([]); setAnswered([]); setError(''); setLoading(true);
    apiPracticeQuestions({
      class_grade: next.grade ? Number(next.grade) : undefined,
      board: next.board || undefined,
      subject_name: next.subject || undefined,
      difficulty: diff || undefined, limit: 10, lang,
    })
      .then((rows) => { setQuestions(rows); setLoading(false); })
      .catch((e) => { setError(String(e)); setLoading(false); });
  };

  // The class and board selects are optional chrome: a response that is not
  // the expected list must never take the whole page down with it.
  useEffect(() => {
    apiBoards().then((rows) => setBoards(Array.isArray(rows) ? rows : [])).catch(() => {});
  }, []);
  useEffect(() => {
    if (scope.grade && scope.board) apiSubjects(Number(scope.grade), scope.board).then(setSubjects).catch(() => setSubjects([]));
    else setSubjects([]);
  }, [scope.grade, scope.board]);

  const setScopeAndLoad = (patch: Partial<typeof scope>) => {
    const next = { ...scope, ...patch };
    // A different class or board has a different subject list: never keep a
    // subject the learner can no longer see, or a level the set may not have.
    if ('grade' in patch || 'board' in patch) next.subject = '';
    setScope(next);
    setDifficulty('');
    load('', next);
  };

  useEffect(() => {
    load('');
    if (getToken()) apiWeakTopics().then(setWeak).catch(() => {});
  }, [lang]);

  const q = questions[idx];

  const anon = !getToken();
  const answer = async (val: unknown) => {
    if (!q || feedback) return;
    if (anon) {
      // No fake "saved offline": without a session nothing will ever sync.
      // The questions stay readable; grading needs the free login.
      setChosen(val);
      setFeedback({ correct: false, explanation: t('needLoginCheck', lang), needsLogin: true });
      return;
    }
    setChosen(val);
    setAnswered((a) => (a.includes(q.id) ? a : [...a, q.id]));
    if (navigator.onLine && getToken()) {
      try {
        const r = await apiPracticeAnswer(q.id, val);
        setFeedback(r);
        setStats((s) => ({ attempted: s.attempted + 1, correct: s.correct + (r.correct ? 1 : 0) }));
        return;
      } catch { /* fall through to offline */ }
    }
    enqueue({ kind: 'practice_answer', question_id: q.id, payload: { answer: val } });
    setFeedback({ correct: false, explanation: 'Saved offline — will sync when online.' });
    setStats((s) => ({ attempted: s.attempted + 1, correct: s.correct }));
  };

  if (error && !questions.length) return <p className="error">{t('errorLoad', lang)}</p>;

  return (
    <div>
      <h1>✏️ {t('practice', lang)}</h1>

      {weak && weak.weak.length > 0 && (
        <div className="card" style={{ borderLeft: '4px solid var(--warning)' }}>
          <strong>🎯 {t('weakTopics', lang)}:</strong>{' '}
          {weak.weak.map((w) => (
            <button key={w.topic} className="btn small ghost" style={{ margin: 4 }}
              onClick={() => { setDifficulty('easy'); load('easy'); }}>
              {w.topic.replace(/_/g, ' ')} ({w.accuracy_pct}%)
            </button>
          ))}
        </div>
      )}

      <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
        <select value={scope.grade} onChange={(e) => setScopeAndLoad({ grade: e.target.value })} aria-label="Class">
          <option value="">Class: all</option>
          {GRADES.map((g) => <option key={g} value={g}>Class {g}</option>)}
        </select>
        <select value={scope.board} onChange={(e) => setScopeAndLoad({ board: e.target.value })} aria-label="Board">
          <option value="">Board: all</option>
          {boards.map((b) => <option key={b.id} value={b.name}>{b.name}</option>)}
        </select>
        <select value={scope.subject} onChange={(e) => setScopeAndLoad({ subject: e.target.value })} aria-label="Subject" disabled={!subjects.length}>
          <option value="">Subject: all</option>
          {subjects.map((s) => <option key={s.id} value={s.name_en}>{pick(lang, s.name_en, s.name_hi, s.name_mr)}</option>)}
        </select>
      </div>

      <div className="quiz-shell">
      <div className="card quiz-main">
        <div className="quiz-top">
          <span className="quiz-count">Question {questions.length ? idx + 1 : '—'} of {questions.length || '—'}</span>
          <span style={{ flex: 1 }} />
          <span className="muted">✓ {stats.correct}/{stats.attempted}</span>
          {q && (
            <button type="button" className={`btn small ${flagged.includes(q.id) ? '' : 'ghost'}`}
              onClick={() => setFlagged((f) => (f.includes(q.id) ? f.filter((x) => x !== q.id) : [...f, q.id]))}>
              ⚑ Review
            </button>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
          {['', 'easy', 'medium', 'hard'].map((d) => (
            <button key={d || 'all'} className={`btn small ${difficulty === d ? '' : 'ghost'}`}
              onClick={() => { setDifficulty(d); load(d); }}>
              {d || 'all'}
            </button>
          ))}
        </div>

        {loading && !questions.length && <div className="skeleton" style={{ height: 80 }} />}
        {!loading && !error && !questions.length && (
          <div className="empty-state">
            <div className="icon" aria-hidden="true">📝</div>
            <p>{t('empty', lang)}</p>
            <button className="btn small" onClick={() => load(difficulty)}>{t('retry', lang)}</button>
          </div>
        )}

        {q && (
          <>
            <strong style={{ fontSize: '1.05rem' }}>{q.prompt}</strong>
            {q.type === 'fill' ? (
              <>
                <input style={{ marginTop: 10 }} value={fillText} disabled={!!feedback}
                  onChange={(e) => setFillText(e.target.value)} placeholder="Answer" />
                {!feedback && <button className="btn" style={{ marginTop: 10 }} disabled={!fillText.trim()} onClick={() => answer(fillText.trim())}>{t('submit', lang)}</button>}
              </>
            ) : (
              <>
                {q.type === 'multi' && !feedback && (
                  <p className="muted" style={{ margin: '6px 0 0' }}>{t('selectAll', lang)}</p>
                )}
                <div role="group" aria-label={q.prompt}>
                {q.options.map((o, oi) => {
                  const picked: number[] = q.type === 'multi' && Array.isArray(chosen) ? chosen : [];
                  const isPicked = q.type === 'multi' ? picked.includes(oi) : chosen === oi;
                  let cls = 'opt';
                  // A signed-out answer is never graded, so it must not look
                  // wrong: keep the pick neutral until a session exists.
                  if ((!feedback || feedback.needsLogin) && isPicked) cls += ' selected';
                  if (feedback && !feedback.needsLogin) {
                    const r = feedback as unknown as { correct_answer?: unknown };
                    const arr = Array.isArray(r.correct_answer) ? r.correct_answer as number[] : r.correct_answer === oi ? [oi] : [];
                    if (arr.includes(oi)) cls += ' correct';
                    else if (isPicked) cls += ' wrong';
                  }
                  return (
                    <button key={oi} type="button" className={cls} aria-pressed={isPicked} disabled={!!feedback} onClick={() => {
                      if (feedback) return;
                      if (q.type === 'multi') {
                        setChosen(picked.includes(oi) ? picked.filter((x) => x !== oi) : [...picked, oi]);
                      } else {
                        answer(oi);
                      }
                    }}>
                      {String.fromCharCode(65 + oi)}. {o}
                    </button>
                  );
                })}
                </div>
                {q.type === 'multi' && !feedback && (
                  <button className="btn" style={{ marginTop: 10 }} onClick={() => answer(Array.isArray(chosen) ? chosen : [])}>{t('submit', lang)}</button>
                )}
              </>
            )}
            {feedback && (
              <>
                <p className={feedback.correct ? 'success' : feedback.needsLogin ? 'muted' : 'error'}>
                  {feedback.correct ? '✅ ' + t('completed', lang) : feedback.needsLogin ? 'ℹ️' : '❌'}
                </p>
                <p className="muted">{feedback.explanation}</p>
                {anon && (
                  <p><a className="btn small" href="/login/student">{t('login', lang)}</a></p>
                )}
              </>
            )}
          </>
        )}
        </div>
        {!!questions.length && (
          <div className="card quiz-palette" aria-label="Question palette">
            <strong>Questions</strong>
            <div className="qgrid">
              {questions.map((qq, qi) => (
                <button key={qq.id} type="button"
                  className={`qnum${qi === idx ? ' cur' : ''}${answered.includes(qq.id) ? ' done' : ''}${flagged.includes(qq.id) ? ' flagged' : ''}`}
                  onClick={() => {
                    setFeedback(null); setChosen(null); setFillText(''); setIdx(qi);
                  }}>
                  {qi + 1}
                </button>
              ))}
            </div>
            <div className="quiz-legend muted"><span>🟩 answered</span><span>⚑ review</span></div>
          </div>
        )}
      </div>
      {!!questions.length && (
        <div className="quiz-nav">
          <button className="btn ghost" disabled={!idx} onClick={() => {
            setFeedback(null); setChosen(null); setFillText(''); setIdx(idx - 1);
          }}>
            ← {t('back', lang)}
          </button>
          <button className="btn" onClick={() => {
            if (feedback || !q) {
              setFeedback(null); setChosen(null); setFillText('');
              if (idx + 1 >= questions.length) load(difficulty);
              else setIdx(idx + 1);
            } else {
              setFeedback(null); setChosen(null); setFillText(''); setIdx((idx + 1) % questions.length);
            }
          }}>
            {t('next', lang)} →
          </button>
        </div>
      )}
      <AdSlot />
    </div>
  );
}
