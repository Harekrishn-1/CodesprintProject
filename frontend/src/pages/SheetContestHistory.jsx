import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import axiosClient from '../utils/axiosClient';
import UserAvatar from '../components/UserAvatar';

function SheetContestHistory() {
  const navigate = useNavigate();

  const [contests, setContests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      setLoading(true);
      const { data } = await axiosClient.get('/sheet/contest/history?limit=30');
      setContests(data.contests);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load history');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (d) => {
    return new Date(d).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const minutesTaken = (c) => {
    if (!c.finishedAt) return null;
    return Math.round((new Date(c.finishedAt) - new Date(c.startedAt)) / 60000);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-base-200 flex items-center justify-center">
        <span className="loading loading-spinner loading-lg"></span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-base-200">
      <div className="max-w-4xl mx-auto px-4 py-8">

        <div className="flex items-center justify-between mb-8 flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold">Revision history</h1>
            <p className="text-base-content/60 text-sm mt-1">
              Your past Striver Sheet revision contests
            </p>
          </div>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => navigate('/sheet-revision')}
          >
            Back to sheet
          </button>
        </div>

        {error && (
          <div className="alert alert-error mb-6">
            <span>{error}</span>
          </div>
        )}

        {contests.length === 0 && (
          <div className="card bg-base-100 shadow">
            <div className="card-body items-center text-center py-16">
              <p className="text-base-content/60">
                No contests yet. Mark some problems and start your first one.
              </p>
              <button
                className="btn btn-primary mt-4"
                onClick={() => navigate('/sheet-revision')}
              >
                Go to sheet
              </button>
            </div>
          </div>
        )}

        <div className="space-y-3">
          {contests.map((c) => {
            const isOpen = expandedId === c._id;
            const taken = minutesTaken(c);
            const total = c.problems.length;
            const solved = c.solvedCount || 0;
            const pct = total > 0 ? Math.round((solved / total) * 100) : 0;

              return (
                
                  <div key={c._id} className="card bg-base-100 shadow">
                      <div className="navbar bg-base-100 border-b border-base-300 px-4">
        <div className="flex-1">
          <button className="btn btn-ghost text-xl" onClick={() => navigate('/')}>CodeSprint</button>
        </div>
        <div className="flex-none flex gap-2 items-center">
          <button className="btn btn-ghost btn-sm" onClick={() => navigate('/problem')}>Problems</button>
          <button className="btn btn-ghost btn-sm" onClick={() => navigate('/contest')}>Contest</button>
          <UserAvatar />
        </div>
      </div>
                <div
                  className="card-body py-4 cursor-pointer"
                  onClick={() => setExpandedId(isOpen ? null : c._id)}
                >
                  <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div>
                      <div className="font-medium">{formatDate(c.startedAt)}</div>
                      <div className="text-sm text-base-content/60 mt-1 flex gap-3 flex-wrap">
                        <span>{total} problems</span>
                        <span>{c.durationMin} min limit</span>
                        {taken !== null && <span>{taken} min taken</span>}
                        {c.status === 'abandoned' && (
                          <span className="badge badge-sm badge-warning">
                            abandoned
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div
                          className={`text-xl font-bold ${
                            pct >= 70
                              ? 'text-success'
                              : pct >= 40
                              ? 'text-warning'
                              : 'text-error'
                          }`}
                        >
                          {solved}/{total}
                        </div>
                        <div className="text-xs text-base-content/50">solved</div>
                      </div>
                      <span className="text-base-content/40">
                        {isOpen ? '▲' : '▼'}
                      </span>
                    </div>
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-base-200 px-6 py-4">
                    <div className="space-y-2">
                      {c.problems.map((p) => (
                        <div
                          key={String(p.sheetProblemId)}
                          className="flex items-center justify-between gap-3 py-2 border-b border-base-200 last:border-0"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium truncate">
                              {p.title}
                            </div>
                            <div className="flex gap-2 mt-1 flex-wrap">
                              {p.difficulty && (
                                <span className={`badge badge-xs ${p.difficulty === 'easy' ? 'badge-success' : p.difficulty === 'medium' ? 'badge-warning' : 'badge-error'}`}>
                                  {p.difficulty}
                                </span>
                              )}
                              <span className="badge badge-xs badge-ghost">
                                {p.topic}
                              </span>
                              {p.pattern && (
                                <span className="badge badge-xs badge-outline">
                                  {p.pattern}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <span
                              className={`badge badge-sm ${
                                p.result === 'solved'
                                  ? 'badge-success'
                                  : p.result === 'skipped'
                                  ? 'badge-warning'
                                  : 'badge-ghost'
                              }`}
                            >
                              {p.result}
                            </span>
                            < a
                              href={p.primaryUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-xs btn-outline"
                              onClick={(e) => e.stopPropagation()}
                            >
                              Open
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default SheetContestHistory;