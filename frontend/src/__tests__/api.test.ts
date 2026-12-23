/**
 * api.ts is the whole network surface of the app, so these tests pin the
 * framing rules the backend depends on: bearer token, JSON vs multipart
 * bodies, 401 session handling and how FastAPI error payloads reach the UI.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiAdminUsers, apiApproveUser, apiCourses, apiDeletePick, apiLocate, apiLogin, apiMaterialUrl,
  apiMaterials, apiMe, apiMyRequests, apiPracticeQuestions, apiReadingList, apiResetConfirm, apiResetRequest, apiSavePick,
  apiSuspendUser, apiTextbookOpenUrl, apiUploadMaterial,
} from '../api';

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = vi.fn<typeof fetch>();

const lastCall = () => {
  const [url, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1];
  return {
    url: String(url),
    init: init ?? {},
    headers: ((init?.headers ?? {}) as Record<string, string>),
  };
};

beforeEach(() => {
  localStorage.clear();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('request framing', () => {
  it('sends the bearer token and a JSON content type', async () => {
    localStorage.setItem('gs_token', 'tok-123');
    fetchMock.mockResolvedValue(jsonResponse(200, { name: 'Asha' }));

    await apiMe();

    const { url, headers } = lastCall();
    expect(url).toBe('/api/auth/me');
    expect(headers.Authorization).toBe('Bearer tok-123');
    expect(headers['Content-Type']).toBe('application/json');
  });

  it('omits Authorization when nobody is logged in', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, {}));

    await apiMe();

    expect(lastCall().headers.Authorization).toBeUndefined();
  });

  it('requests the whole public materials shelf', async () => {
    // The backend defaults to 20; the public shelf now has more than that.
    fetchMock.mockResolvedValue(jsonResponse(200, []));
    await apiMaterials({ board: 'CBSE' });
    expect(lastCall().url).toBe('/api/materials?limit=100&board=CBSE');
  });

  it('carries the HTTP status on a failed request', async () => {
    // A caller has to tell the sign-in wall (401) from a server failure to
    // offer the right way out.
    fetchMock.mockResolvedValue(jsonResponse(401, { detail: 'Not authenticated' }));

    const error = await apiMe().catch((e: unknown) => e);

    expect((error as Error).message).toBe('Not authenticated');
    expect((error as { status?: number }).status).toBe(401);
  });

  it('scopes practice questions by class, board and subject', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, []));
    await apiPracticeQuestions({
      class_grade: 8, board: 'Maharashtra SSC', subject_name: 'Mathematics',
      difficulty: 'easy', limit: 10, lang: 'en',
    });
    expect(lastCall().url).toBe(
      '/api/learn/practice/questions?class_grade=8&board=Maharashtra+SSC&subject_name=Mathematics&difficulty=easy&limit=10&lang=en');
  });

  it('posts multipart uploads untouched', async () => {
    // Regression: FormData used to go through JSON.stringify, which produces
    // "{}" — the backend then answered 422 for every material upload.
    const fd = new FormData();
    fd.set('title', 'My notes');
    fd.set('file', new File(['%PDF-1.4 fake'], 'notes.pdf', { type: 'application/pdf' }));
    fetchMock.mockResolvedValue(jsonResponse(201, { id: 1, status: 'pending' }));

    await apiUploadMaterial(fd);

    const { init, headers } = lastCall();
    expect(init.body).toBe(fd);
    expect(headers['Content-Type']).toBeUndefined(); // browser sets the boundary
  });

  it('sends login as form-encoded credentials with no bearer token', async () => {
    localStorage.setItem('gs_token', 'stale-token');
    fetchMock.mockResolvedValue(jsonResponse(200, { access_token: 'fresh' }));

    await apiLogin('learner@x.in', 'Secret@123');

    const { url, init, headers } = lastCall();
    expect(url).toBe('/api/auth/token');
    expect(headers['Content-Type']).toBe('application/x-www-form-urlencoded');
    expect(String(init.body)).toBe('username=learner%40x.in&password=Secret%40123');
    expect(headers.Authorization).toBeUndefined();
  });
});

describe('password reset', () => {
  it('posts the request and confirm payloads to the auth routes', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }));

    await apiResetRequest('learner@x.in');
    const request = lastCall();
    expect(request.url).toBe('/api/auth/reset-request');
    expect(JSON.parse(String(request.init.body))).toEqual({ email: 'learner@x.in' });

    await apiResetConfirm('learner@x.in', '123456', 'NewSecret@123');
    const confirm = lastCall();
    expect(confirm.url).toBe('/api/auth/reset-confirm');
    expect(JSON.parse(String(confirm.init.body))).toEqual({
      email: 'learner@x.in', code: '123456', new_password: 'NewSecret@123',
    });
  });

  it('shows the backend explanation when SMTP is not configured', async () => {
    fetchMock.mockResolvedValue(jsonResponse(503, {
      detail: 'Password reset is temporarily unavailable. Please ask your school administrator to reset your password.',
    }));

    await expect(apiResetRequest('learner@x.in')).rejects.toThrow(/ask your school administrator/i);
  });
});

describe('error handling', () => {
  it('clears the session and notifies the app on 401 so it falls back to login', async () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    let expired = 0;
    target.addEventListener('gs:session-expired', () => { expired += 1; });
    localStorage.setItem('gs_token', 'expired');
    localStorage.setItem('gs_user', JSON.stringify({ name: 'Asha' }));
    fetchMock.mockResolvedValue(jsonResponse(401, { detail: 'Could not validate credentials' }));

    await expect(apiMe()).rejects.toThrow('Could not validate credentials');

    expect(localStorage.getItem('gs_token')).toBeNull();
    expect(localStorage.getItem('gs_user')).toBeNull();
    // Storage alone left React believing the user was still signed in.
    expect(expired).toBe(1);
  });

  it('surfaces FastAPI validation arrays as readable errors', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(422, { detail: [{ loc: ['body', 'name'], msg: 'field required' }] }));

    await expect(apiMe()).rejects.toThrow('field required');
  });

  it('keeps statusText when the error body is not JSON', async () => {
    // 500 is not a wake-up status, so this returns immediately (502/503/504
    // intentionally wait and retry — covered below).
    fetchMock.mockResolvedValue(new Response('boom', { status: 500, statusText: 'Offline' }));

    await expect(apiMe()).rejects.toThrow('Offline');
  });

  it('retries a read when a waking backend answers 503', async () => {
    vi.useFakeTimers();
    fetchMock
      .mockResolvedValueOnce(jsonResponse(503, { detail: 'service starting' }))
      .mockResolvedValueOnce(jsonResponse(200, { name: 'Asha' }));

    const request = apiMe();
    await vi.advanceTimersByTimeAsync(5_000);

    await expect(request).resolves.toEqual({ name: 'Asha' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('turns a stalled request into a friendly timeout instead of hanging forever', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(new DOMException('Aborted', 'AbortError'));
      });
    }));

    const request = apiMe();
    const failed = expect(request).rejects.toThrow(/taking longer than usual to wake up/i);
    await vi.advanceTimersByTimeAsync(60_000);
    await failed;
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('query building', () => {
  it('drops null/undefined/empty filters instead of sending them', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { total: 0, items: [] }));

    await apiCourses({ class_grade: 8, board: null, subject_id: undefined, difficulty: '', limit: 10 });

    expect(lastCall().url).toBe('/api/courses?class_grade=8&limit=10');
  });

  it('builds download URLs against the api prefix', () => {
    expect(apiMaterialUrl(3)).toBe('/api/materials/3/download');
  });
});

describe('admin approval actions', () => {
  it('lists users and posts approve/suspend at the matching admin routes', async () => {
    localStorage.setItem('gs_token', 'tok-admin');
    // A fresh Response per call — a Response body can only be read once.
    fetchMock.mockImplementation(async () => jsonResponse(200, []));

    await apiAdminUsers(50);
    expect(lastCall().url).toBe('/api/admin/users?limit=50');
    expect(lastCall().headers.Authorization).toBe('Bearer tok-admin');

    await apiApproveUser(7);
    expect(lastCall().url).toBe('/api/admin/users/7/approve');
    expect(lastCall().init.method).toBe('POST');

    await apiSuspendUser(7);
    expect(lastCall().url).toBe('/api/admin/users/7/suspend');
    expect(lastCall().init.method).toBe('POST');
  });

  it('lets a refusal reach the UI verbatim', async () => {
    // The admin page prints this message. The old hardcoded
    // "Admin access required" swallowed it, hiding why the API refused.
    fetchMock.mockResolvedValue(
      jsonResponse(403, { detail: 'Cannot change your own approval status' }));

    await expect(apiSuspendUser(1)).rejects.toThrow('Cannot change your own approval status');
  });

  it('keeps role_status on the login response so the session can store it', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, { access_token: 'tok', role: 'teacher', role_status: 'pending' }));

    const tok = await apiLogin('newteacher@x.in', 'Secret@123');

    expect(tok.role_status).toBe('pending');
  });
});

describe('reader + Smart Book Finder', () => {
  it('builds the reader URL and its Save / publisher modes', () => {
    // Same-origin by default: the backend streams the official PDF itself,
    // so the viewer frame never navigates the student to a portal.
    expect(apiTextbookOpenUrl(12)).toBe('/api/textbooks/12/open');
    expect(apiTextbookOpenUrl(12, 'dl')).toBe('/api/textbooks/12/open?dl=1');
    expect(apiTextbookOpenUrl(12, 'ext')).toBe('/api/textbooks/12/open?ext=1');
    // NCERT chapter editions page the same viewer, one chapter at a time.
    expect(apiTextbookOpenUrl(12, undefined, 2)).toBe('/api/textbooks/12/open?chapter=2');
    expect(apiTextbookOpenUrl(12, 'dl', 3)).toBe('/api/textbooks/12/open?dl=1&chapter=3');
  });

  it('posts the finder query with its class context and reads the ETA back', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, {
      result: 'queued', position: 2, pending: true, eta_seconds: 10, elapsed_s: 1.2 }));

    const res = await apiLocate('गणित 8', 8, 'Maharashtra SSC', 'mr');

    const { url, init, headers } = lastCall();
    expect(url).toBe('/api/library/locate');
    expect(init.method).toBe('POST');
    expect(headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(String(init.body))).toEqual({
      q: 'गणित 8', class_grade: 8, board: 'Maharashtra SSC', lang: 'mr', stream: '' });
    expect(res.result).toBe('queued');
    expect(res.position).toBe(2);
  });

  it('reads my own queue when signed in', async () => {
    localStorage.setItem('gs_token', 'tok-1');
    fetchMock.mockResolvedValue(jsonResponse(200, []));

    await apiMyRequests();

    expect(lastCall().url).toBe('/api/library/requests');
    expect(lastCall().headers.Authorization).toBe('Bearer tok-1');
  });
});

describe('Monthly Reading List', () => {
  it('reads the public list without a session (book club: everyone sees it)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, []));

    await apiReadingList();

    expect(lastCall().url).toBe('/api/library/reading');
    expect(lastCall().headers.Authorization).toBeUndefined();
  });

  it("narrows to the teacher's own picks with mine=1, still bearer-authed", async () => {
    localStorage.setItem('gs_token', 'tok-t');
    fetchMock.mockResolvedValue(jsonResponse(200, []));

    await apiReadingList(true);

    expect(lastCall().url).toBe('/api/library/reading?mine=1');
    expect(lastCall().headers.Authorization).toBe('Bearer tok-t');
  });

  it('posts a pick as JSON and withdraws it with DELETE', async () => {
    localStorage.setItem('gs_token', 'tok-t');
    fetchMock.mockImplementation(async () => jsonResponse(200, { id: 4, created: true }));

    await apiSavePick({ month: '2026-10', title: 'Rich Dad Poor Dad', note: 'Chapter 1' });
    const posted = lastCall();
    expect(posted.url).toBe('/api/library/reading');
    expect(posted.init.method).toBe('POST');
    expect(JSON.parse(String(posted.init.body))).toEqual({
      month: '2026-10', title: 'Rich Dad Poor Dad', note: 'Chapter 1' });

    await apiDeletePick(4);
    const gone = lastCall();
    expect(gone.url).toBe('/api/library/reading/4');
    expect(gone.init.method).toBe('DELETE');
    expect(gone.headers.Authorization).toBe('Bearer tok-t');
  });
});
