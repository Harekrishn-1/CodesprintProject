import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router';
import axiosClient from '../utils/axiosClient';

function SheetContestPage() {
  const { contestId } = useParams();
  const navigate = useNavigate();

  const [contest, setContest] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [pendingIds, setPendingIds] = useState(new Set());
  const [finishing, setFinishing] = useState(false);

  const finishedRef = useRef(false);

  useEffect(() => {
    loadContest();
  }, [contestId]);

  const loadContest = async () => {
    try {
      setLoading(true);
      const { data } = await axiosClient.get('/sheet/contest/active');

      if (!data.contest) {
        setError('This contest is no longer active.');
        setLoading(false);
        return;
      }

      if (String(data.contest._id) !== String(contestId)) {
        navigate(`/sheet-revision/contest/${data.contest._id}`, { replace: true });
        return;
      }

      setContest(data.contest);
      setSecondsLeft(data.secondsLeft ?? 0);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load the contest');
    } finally {
      setLoading(false);
    }
  };

  const finishContest = useCallback(async () => {
    if (finishedRef.current) return;
    finishedRef.current = true;

    try {
      setFinishing(true);
      const { data } = await axiosClient.post(`/sheet/contest/${contestId}/finish`);
      setResult(data.result);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not finish the contest');
      finishedRef.current = false;
    } finally {
      setFinishing(false);
    }
  }, [contestId]);

  // countdown
  useEffect(() => {
    if (secondsLeft === null || result) return;

    if (secondsLeft <= 0) {
      finishContest();
      return;
    }

    const id = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(id);
          return 0;
        }
        return s - 1;
      });
    }, 1000);

    return () => clearInterval(id);
  }, [secondsLeft, result, finishContest]);

  const markProblem = async (sheetProblemId, newResult) => {
    if (pendingIds.has(sheetProblemId)) return;

    setPendingIds((prev) => new Set(prev).add(sheetProblemId));

    const previous = contest.problems.find(
      (p) => String(p.sheetProblemId) === String(sheetProblemId)
    )?.result;

    // optimistic
    setContest((prev) => ({
      ...prev,
      problems: prev.problems.map((p) =>
        String(p.sheetProblemId) === String(sheetProblemId)
          ? { ...p, result: newResult }
          : p
      ),
    }));

    try {
      await axiosClient.patch(
        `/sheet/contest/${contestId}/problem/${sheetProblemId}`,
        { result: newResult }
      );
    } catch (err) {
      // rollback
      setContest((prev) => ({
        ...prev,
        problems: prev.problems.map((p) =>
          String(p.sheetProblemId) === String(sheetProblemId)
            ? { ...p, result: previous }
            : p
        ),
      }));
      setError(err.response?.data?.message || 'Could not save that');
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev);
        next.delete(sheetProblemId);
        return next;
      });
    }
  };

  const formatTime = (s) => {
    if (s === null) return '--:--';
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-base-200 flex items-center justify-center">
        <span className="loading loading-spinner loading-lg"></span>
      </div>
    );
  }

  // ---------- result screen ----------
  if (result) {
    return (
      <div className="min-h-screen bg-base-200">
        <div className="max-w-3xl mx-auto px-4 py-12">
          <div className="card bg-base-100 shadow-lg">
            <div className="card-body">
              <h1 className="text-2xl font-bold">Contest finished</h1>

              <div className="stats shadow mt-6 bg-base-200">
                <div className="stat">
                  <div className="stat-title">Solved</div>
                  <div className="stat-value text-success">{result.solved}</div>
                  <div className="stat-desc">out of {result.total}</div>
                </div>
                <div className="stat">
                  <div className="stat-title">Skipped</div>
                  <div className="stat-value">{result.skipped}</div>
                </div>
                <div className="stat">
                  <div className="stat-title">Time taken</div>
                  <div className="stat-value text-primary">{result.timeTakenMin}</div>
                  <div className="stat-desc">of {result.durationMin} minutes</div>
                </div>
              </div>

              {result.pending > 0 && (
                <p className="text-sm text-warning mt-4">
                  {result.pending} problem{result.pending > 1 ? 's were' : ' was'} left
                  unmarked. Those keep their earlier revision schedule.
                </p>
              )}

              <div className="mt-6">
                <h3 className="font-semibold mb-3">By topic</h3>
                <div className="space-y-2">
                  {Object.entries(result.byTopic).map(([topic, v]) => (
                    <div key={topic} className="flex items-center gap-3">
                      <span className="w-40 text-sm">{topic}</span>
                      <progress
                        className="progress progress-success flex-1"
                        value={v.solved}
                        max={v.total}
                      ></progress>
                      <span className="text-sm text-base-content/60">
                        {v.solved}/{v.total}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card-actions justify-end mt-8">
                <button
                  className="btn btn-ghost"
                  onClick={() => navigate('/sheet-revision/history')}
                >
                  History
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => navigate('/sheet-revision')}
                >
                  Back to sheet
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- error with no contest ----------
  if (error && !contest) {
    return (
      <div className="min-h-screen bg-base-200 flex items-center justify-center">
        <div className="card bg-base-100 shadow max-w-md">
          <div className="card-body items-center text-center">
            <p>{error}</p>
            <button
              className="btn btn-primary mt-4"
              onClick={() => navigate('/sheet-revision')}
            >
              Back to sheet
            </button>
          </div>
        </div>
      </div>
    );
  }

  const solvedCount = contest.problems.filter((p) => p.result === 'solved').length;
  const lowTime = secondsLeft !== null && secondsLeft < 300;

  return (
    <div className="min-h-screen bg-base-200">
      {/* sticky timer bar */}
      <div className="sticky top-0 z-20 bg-base-100 border-b border-base-300 shadow-sm">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div>
            <div className="font-semibold">Revision contest</div>
            <div className="text-sm text-base-content/60">
              {solvedCount} of {contest.problems.length} solved
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div
              className={`font-mono text-2xl font-bold ${
                lowTime ? 'text-error' : 'text-primary'
              }`}
            >
              {formatTime(secondsLeft)}
            </div>
            <button
              className="btn btn-sm btn-outline"
              onClick={finishContest}
              disabled={finishing}
            >
              {finishing ? 'Finishing...' : 'Finish'}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-8">
        {error && (
          <div className="alert alert-error mb-6">
            <span>{error}</span>
            <button className="btn btn-sm btn-ghost" onClick={() => setError(null)}>
              Dismiss
            </button>
          </div>
        )}

        <div className="space-y-4">
          {contest.problems.map((p, i) => (
            <div
              key={p.sheetProblemId}
              className={`card bg-base-100 shadow transition ${
                p.result === 'solved' ? 'border-l-4 border-success' : ''
              } ${p.result === 'skipped' ? 'border-l-4 border-warning opacity-70' : ''}`}
            >
              <div className="card-body py-4">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm text-base-content/50">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <h3 className="font-semibold">{p.title}</h3>
                    </div>

                    <div className="flex gap-2 flex-wrap items-center">
                      {p.difficulty && (
                        <span className={`badge badge-sm ${p.difficulty === 'easy' ? 'badge-success' : p.difficulty === 'medium' ? 'badge-warning' : 'badge-error'}`}>
                          {p.difficulty}
                        </span>
                      )}
                      <span className="badge badge-sm badge-ghost">{p.topic}</span>
                      {p.pattern && (
                        <span className="badge badge-sm badge-outline">{p.pattern}</span>
                      )}
                      {p.priorityScore >= 9999 ? (
                        <span className="text-xs text-base-content/50">
                          never revised
                        </span>
                      ) : (
                        <span className="text-xs text-base-content/50">
                          priority {p.priorityScore}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2 flex-wrap">
                    < a
                      href={p.primaryUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-sm btn-primary"
                    >
                      Open on {p.platform === 'leetcode' ? 'LeetCode' : 'GFG'}
                    </a>

                    <button
                      className={`btn btn-sm ${
                        p.result === 'solved' ? 'btn-success' : 'btn-outline'
                      }`}
                      disabled={pendingIds.has(String(p.sheetProblemId))}
                      onClick={() => markProblem(p.sheetProblemId, 'solved')}
                    >
                      Solved
                    </button>

                    <button
                      className={`btn btn-sm ${
                        p.result === 'skipped' ? 'btn-warning' : 'btn-outline'
                      }`}
                      disabled={pendingIds.has(String(p.sheetProblemId))}
                      onClick={() => markProblem(p.sheetProblemId, 'skipped')}
                    >
                      Skip
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 text-center">
          <button
            className="btn btn-primary"
            onClick={finishContest}
            disabled={finishing}
          >
            {finishing ? 'Finishing...' : 'Finish contest'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default SheetContestPage;