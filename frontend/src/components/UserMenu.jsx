import { signOut } from 'firebase/auth';
import { auth } from '../firebase';

export default function UserMenu({ user }) {
  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  return (
    <div className="flex items-center gap-3 px-4 md:px-6 py-3 md:py-4 bg-slate-900/90 border-b border-slate-800">
      <div className="flex-1">
        <p className="text-sm font-medium text-slate-100 leading-tight">{user.displayName || 'User'}</p>
        <p className="text-xs text-slate-400 leading-tight">{user.email}</p>
      </div>
      <button
        onClick={handleSignOut}
        className="px-3 py-1.5 text-sm font-medium text-slate-100 bg-slate-800 hover:bg-indigo-600 border border-slate-700 hover:border-indigo-500 rounded-lg transition-all duration-200"
      >
        Sign Out
      </button>
    </div>
  );
}
