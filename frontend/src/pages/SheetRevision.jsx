import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router';
import axiosClient from '../utils/axiosClient';
import UserAvatar from '../components/UserAvatar';

function SheetRevision() {
  const navigate = useNavigate();

  const [problems, setProblems] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // filters
  const [topicFilter, setTopicFilter] = useState('all');
  const [showOnlyMarked, setShowOnlyMarked] = useState(false);
  const [search, setSearch] = useState('');

  // contest setup
  const [problemCount, setProblemCount] = useState(5);
  const [durationMin, setDurationMin] = useState(30);
  const [starting, setStarting] = useState(false);

  // per-problem pending state so buttons don't double-fire
  const [pendingIds, setPendingIds] = useState(new Set());

  useEffect(() => {
    loadData();
    checkActiveContest();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [pRes, sRes] = await Promise.all([
        axiosClient.get('/sheet/problems'),
        axiosClient.get('/sheet/stats'),
      ]);
      setProblems(pRes.data.problems);
      setStats(sRes.data);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load the sheet');
    } finally {
      setLoading(false);
    }
  };

  const checkActiveContest = async () => {
    try {
      const { data } = await axiosClient.get('/sheet/contest/active');
      if (data.contest) {
        navigate(`/sheet-revision/contest/${data.contest._id}`);
      }
    } catch {
      // koi active contest nahi — normal hai
    }
  };

  const toggleMark = async (problemId) => {
    if (pendingIds.has(problemId)) return;

    setPendingIds((prev) => new Set(prev).add(problemId));

    // optimistic update
    setProblems((prev) =>
      prev.map((p) => (p._id === problemId ? { ...p, isMarked: !p.isMarked } : p))
    );

    try {
      const { data } = await axiosClient.post(`/sheet/mark/${problemId}`);
      setProblems((prev) =>
        prev.map((p) => (p._id === problemId ? { ...p, isMarked: data.isMarked } : p))
      );
      const sRes = await axiosClient.get('/sheet/stats');
      setStats(sRes.data);
    } catch (err) {
      // rollback
      setProblems((prev) =>
        prev.map((p) => (p._id === problemId ? { ...p, isMarked: !p.isMarked } : p))
      );
      setError(err.response?.data?.message || 'Could not update');
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev);
        next.delete(problemId);
        return next;
      });
    }
  };

  const startContest = async () => {
    try {
      setStarting(true);
      setError(null);
      const { data } = await axiosClient.post('/sheet/contest/start', {
        problemCount: Number(problemCount),
        durationMin: Number(durationMin),
      });
      navigate(`/sheet-revision/contest/${data.contest._id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not start the contest');
    } finally {
      setStarting(false);
    }
  };

  const topics = useMemo(() => {
    const set = new Set(problems.map((p) => p.topic));
    return ['all', ...Array.from(set)];
  }, [problems]);

  const visible = useMemo(() => {
    return problems.filter((p) => {
      if (topicFilter !== 'all' && p.topic !== topicFilter) return false;
      if (showOnlyMarked && !p.isMarked) return false;
      if (search && !p.title.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [problems, topicFilter, showOnlyMarked, search]);

  // group visible problems by step for display
  // Step → Category → problems  (Striver ka original arrangement)
  const grouped = useMemo(() => {
    const steps = new Map();
    visible.forEach((p) => {
      const stepKey = p.step || p.topic;
      if (!steps.has(stepKey)) steps.set(stepKey, new Map());
      const cats = steps.get(stepKey);
      const catKey = p.category || 'Problems';
      if (!cats.has(catKey)) cats.set(catKey, []);
      cats.get(catKey).push(p);
    });
    return Array.from(steps.entries()).map(([step, cats]) => ({
      step,
      categories: Array.from(cats.entries()).map(([name, problems]) => ({
        name,
        problems,
      })),
    }));
  }, [visible]);

  if (loading) {
    return (
      <div className="min-h-screen bg-base-200 flex items-center justify-center">
        <span className="loading loading-spinner loading-lg"></span>
      </div>
    );
  }

    return (
      
        <div className="min-h-screen bg-base-200">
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
      <div className="max-w-6xl mx-auto px-4 py-8">

        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold">Striver Sheet Revision</h1>
          <p className="text-base-content/60 mt-2">
            Mark the problems you want to revise. Contests pull from your marked
            list, prioritising whatever you have neglected the longest.
          </p>
          <p className="text-xs text-base-content/40 mt-2">
            Problem set curated by Striver — takeuforward.org
          </p>
        </div>

        {error && (
          <div className="alert alert-error mb-6">
            <span>{error}</span>
            <button className="btn btn-sm btn-ghost" onClick={() => setError(null)}>
              Dismiss
            </button>
          </div>
        )}

        {/* Stats */}
        {stats && (
          <div className="stats shadow w-full mb-6 bg-base-100">
            <div className="stat">
              <div className="stat-title">Marked for revision</div>
              <div className="stat-value text-primary">{stats.totalMarked}</div>
              <div className="stat-desc">out of {stats.totalInSheet} in the sheet</div>
            </div>
            <div className="stat">
              <div className="stat-title">Never revised</div>
              <div className="stat-value">{stats.neverRevised}</div>
              <div className="stat-desc">these come up first</div>
            </div>
            <div className="stat">
              <div className="stat-title">Estimated cycle</div>
              <div className="stat-value text-secondary">
                {stats.estimatedCycleDays || '—'}
              </div>
              <div className="stat-desc">
                days to cover everything at 5 problems a day
              </div>
            </div>
          </div>
        )}

        {/* Contest setup */}
        <div className="card bg-base-100 shadow mb-8">
          <div className="card-body">
            <h2 className="card-title text-lg">Start a revision contest</h2>
            <div className="flex flex-wrap gap-4 items-end mt-2">
              <div className="form-control">
                <label className="label">
                  <span className="label-text">Number of problems</span>
                </label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={problemCount}
                  onChange={(e) => setProblemCount(e.target.value)}
                  className="input input-bordered w-40"
                />
              </div>

              <div className="form-control">
                <label className="label">
                  <span className="label-text">Duration (minutes)</span>
                </label>
                <input
                  type="number"
                  min="5"
                  max="180"
                  step="5"
                  value={durationMin}
                  onChange={(e) => setDurationMin(e.target.value)}
                  className="input input-bordered w-40"
                />
              </div>

              <button
                className="btn btn-primary"
                onClick={startContest}
                disabled={starting || !stats?.totalMarked}
              >
                {starting ? 'Starting...' : 'Start contest'}
              </button>

              <button
                className="btn btn-ghost"
                onClick={() => navigate('/sheet-revision/history')}
              >
                History
              </button>
            </div>

            {!stats?.totalMarked && (
              <p className="text-sm text-warning mt-2">
                Mark at least one problem below before starting a contest.
              </p>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3 items-center mb-6">
          <input
            type="text"
            placeholder="Search problems"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input input-bordered input-sm w-64"
          />

          <select
            className="select select-bordered select-sm"
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
          >
            {topics.map((t) => (
              <option key={t} value={t}>
                {t === 'all' ? 'All topics' : t}
              </option>
            ))}
          </select>

          <label className="label cursor-pointer gap-2">
            <input
              type="checkbox"
              className="checkbox checkbox-sm"
              checked={showOnlyMarked}
              onChange={(e) => setShowOnlyMarked(e.target.checked)}
            />
            <span className="label-text">Only marked</span>
          </label>

          <span className="text-sm text-base-content/50 ml-auto">
            Showing {visible.length} problems
          </span>
        </div>

        {/* Problem list */}
        <div className="space-y-6">
          {grouped.map(({ step, categories }) => {
            const allInStep = categories.flatMap((c) => c.problems);
            return (
              <div key={step} className="card bg-base-100 shadow">
                <div className="card-body p-0">
                  <div className="px-6 py-4 border-b border-base-300 flex justify-between items-center">
                    <h3 className="font-semibold text-lg">{step}</h3>
                    <span className="text-sm text-base-content/50">
                      {allInStep.filter((p) => p.isMarked).length} / {allInStep.length} marked
                    </span>
                  </div>

                  {categories.map(({ name, problems }) => (
                    <div key={name}>
                      <div className="px-6 py-2 bg-base-200/50 border-b border-base-300">
                        <span className="text-xs font-medium uppercase tracking-wider text-base-content/60">
                          {name}
                        </span>
                      </div>

                      <div className="divide-y divide-base-200">
                        {problems.map((p) => (
                          <div key={p._id} className="px-6 py-3 flex items-center gap-4 hover:bg-base-200/40">
                            <input
                              type="checkbox"
                              className="checkbox checkbox-primary"
                              checked={p.isMarked}
                              disabled={pendingIds.has(p._id)}
                              onChange={() => toggleMark(p._id)}
                            />

                            <div className="flex-1 min-w-0">
                              <div className="font-medium truncate">{p.title}</div>
                              <div className="flex gap-2 items-center mt-1 flex-wrap">
                                {p.difficulty && (
                                  <span className={`badge badge-sm ${p.difficulty === 'easy' ? 'badge-success' : p.difficulty === 'medium' ? 'badge-warning' : 'badge-error'}`}>
                                    {p.difficulty}
                                  </span>
                                )}
                                {p.pattern && (
                                  <span className="badge badge-sm badge-outline">{p.pattern}</span>
                                )}
                                {p.revisionCount > 0 && (
                                  <span className="text-xs text-base-content/50">revised {p.revisionCount}x</span>
                                )}
                              </div>
                            </div>

                            <div className="flex gap-2 flex-shrink-0">
                              {p.leetcodeUrl && (
                                <a href={p.leetcodeUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-outline">LeetCode</a>
                              )}
                              {p.gfgUrl && (
                                <a href={p.gfgUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-outline">GFG</a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {visible.length === 0 && (
          <div className="text-center py-16 text-base-content/50">
            No problems match your filters.
          </div>
        )}
      </div>
    </div>
  );
}

export default SheetRevision;