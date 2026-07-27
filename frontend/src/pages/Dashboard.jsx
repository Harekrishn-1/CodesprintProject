import { useState, useEffect } from 'react';
import { NavLink } from 'react-router';
import { useSelector, useDispatch } from 'react-redux';
import { logoutUser } from '../authSlice';
import axiosClient from '../utils/axiosClient';
import UserAvatar from '../components/UserAvatar';
import StriverSheetCard from '../components/StriverSheetCard';
import SheetContestList from '../components/SheetContestList';

function Dashboard() {
  const { user } = useSelector((state) => state.auth);
  const dispatch = useDispatch();
  const [totalProblems, setTotalProblems] = useState(0);
  const [solved, setSolved] = useState([]);
  const [history, setHistory] = useState([]);
 


  const count = (d) => solved.filter((p) => p.difficulty === d).length;

  return (
    <div className="min-h-screen bg-base-200">
      {/* Navbar */}
     <div className="navbar bg-base-100 shadow-lg px-4">
        <div className="flex-1">
          <span className="btn btn-ghost text-xl">CodeSprint</span>
        </div>
        <div className="flex-none flex items-center gap-2">
          <NavLink to="/problems" className="btn btn-ghost btn-sm">Problems</NavLink>
          <NavLink to="/contest" className="btn btn-ghost btn-sm">Contest</NavLink>
          <NavLink to="/sheet-revision" className="btn btn-ghost btn-sm"> Striver Sheet </NavLink>
          {user?.role === 'admin' && (
            <NavLink to="/admin" className="btn btn-ghost btn-sm">Admin</NavLink>
          )}
          <UserAvatar />
        </div>
      </div>

      <div className="container mx-auto p-4 max-w-4xl">
        {/* Greeting + stats */}
        <div className="mt-6 mb-6">
          <h1 className="text-3xl font-bold">Welcome back, {user?.firstName}</h1>
          <p className="text-base-content/60">Pick up where you left off.</p>
        </div>

       
        {/* Contest hero */}
       <StriverSheetCard />

        {/* Two columns: recent contests + quick actions */}
        <SheetContestList limit={4} title="Recent Contests" />
      </div>
    </div>
  );
}

export default Dashboard;