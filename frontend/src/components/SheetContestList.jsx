import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import axiosClient from '../utils/axiosClient';

function SheetContestList({ limit = 4, title = 'Recent Sheet Contests' }) {
  const navigate = useNavigate();
  const [contests, setContests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axiosClient.get(`/sheet/contest/history?limit=${limit}`)
      .then(({ data }) => setContests(data.contests || []))
      .catch(() => setContests([]))
      .finally(() => setLoading(false));
  }, [limit]);

  const fmt = (d) => new Date(d).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });

  return (
    <div className="card bg-base-100 shadow">
      <div className="card-body">
        <div className="flex justify-between items-center mb-2">
          <h2 className="card-title">{title}</h2>
          {contests.length > 0 && (
            <button className="btn btn-ghost btn-xs" onClick={() => navigate('/sheet-revision/history')}>
              View all
            </button>
          )}
        </div>

        {loading && <span className="loading loading-spinner loading-sm"></span>}

        {!loading && contests.length === 0 && (
          <p className="text-base-content/60 text-sm">No sheet contests yet.</p>
        )}

        {!loading && contests.length > 0 && (
          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Duration</th>
                  <th>Solved</th>
                </tr>
              </thead>
              <tbody>
                {contests.map((c) => (
                  <tr key={c._id}>
                    <td>{fmt(c.startedAt)}</td>
                    <td>{c.durationMin} min</td>
                    <td className="font-semibold">
                      {c.solvedCount || 0}/{c.problems.length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default SheetContestList;