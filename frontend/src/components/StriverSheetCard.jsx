import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import axiosClient from '../utils/axiosClient';

function StriverSheetCard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    axiosClient.get('/sheet/stats')
      .then(({ data }) => setStats(data))
      .catch(() => setStats(null));
  }, []);

  return (
    <div className="card bg-primary text-primary-content shadow-lg mb-6">
      <div className="card-body flex-row justify-between items-center gap-4 flex-wrap">
        <div>
          <h2 className="card-title text-2xl">Striver Sheet Revision</h2>
          <p className="opacity-90 mt-1">
            A timed contest from your marked problems — the ones you have neglected longest come first.
          </p>
          {stats && (
            <p className="text-sm opacity-75 mt-2">
              {stats.totalMarked} of {stats.totalInSheet} marked · {stats.totalRevised} revised
            </p>
          )}
        </div>
        <button className="btn btn-neutral" onClick={() => navigate('/sheet-revision')}>
          Open Sheet
        </button>
      </div>
    </div>
  );
}

export default StriverSheetCard;