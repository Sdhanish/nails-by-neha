import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { Sparkles, Lock, Mail, AlertCircle, ArrowRight, ShieldCheck } from 'lucide-react';
import { isSupabaseConfigured } from '../../services/supabase';

export default function AdminLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, loading, authError } = useAdminAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState(null);

  const from = location.state?.from?.pathname || '/admin';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError(null);

    if (!email || !password) {
      setLocalError('Please enter both email and password');
      return;
    }

    const res = await login(email, password);
    if (res.success) {
      navigate(from, { replace: true });
    }
  };

  const handleFillDemoAdmin = async () => {
    setEmail('admin@nailsbyneha.com');
    setPassword('Admin@Neha2026!');
    const res = await login('admin@nailsbyneha.com', 'Admin@Neha2026!');
    if (res.success) {
      navigate(from, { replace: true });
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#FAF7F5] via-[#FFFDFD] to-[#F5ECE8] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center space-y-2">
        <Link to="/" className="inline-block group">
          <span className="font-serif text-2xl sm:text-3xl tracking-tight text-[#1E1A1D]">
            nails & lashes <span className="font-light italic text-[#8E3A59]">by neha</span>
          </span>
        </Link>
        <div className="flex items-center justify-center gap-1.5 text-xs uppercase font-bold tracking-widest text-[#8E3A59]">
          <ShieldCheck className="w-4 h-4" />
          <span>Atelier Admin Console</span>
        </div>
        <p className="text-xs text-[#7A7279]">
          Sign in to manage catalog, products, inventory, and atelier collections
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-white py-8 px-6 shadow-sm border border-[#F0E6E5] rounded-3xl sm:px-10 space-y-6">
          {/* Status Indicator */}
          <div className="flex items-center justify-between p-2.5 rounded-2xl bg-[#FAF7F5] border border-[#F0E6E5] text-[11px]">
            <span className="text-[#7A7279]">Database Connection:</span>
            <span className={`font-semibold flex items-center gap-1.5 ${isSupabaseConfigured() ? 'text-emerald-700' : 'text-amber-700'}`}>
              <span className={`w-2 h-2 rounded-full ${isSupabaseConfigured() ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
              {isSupabaseConfigured() ? 'Supabase Live' : 'Local Sandbox Mode'}
            </span>
          </div>

          {(localError || authError) && (
            <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{localError || authError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                Admin Email
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#A89FA4]">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@nailsbyneha.com"
                  required
                  className="block w-full pl-10 pr-3.5 py-2.5 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-2xl focus:outline-none focus:border-[#8E3A59] focus:bg-white transition-all text-[#2C272E]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#A89FA4]">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  className="block w-full pl-10 pr-3.5 py-2.5 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-2xl focus:outline-none focus:border-[#8E3A59] focus:bg-white transition-all text-[#2C272E]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-2xl text-xs font-bold text-white bg-[#8E3A59] hover:bg-[#742E48] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <>
                  <span>Sign In to Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Demo Login Quick Fill */}
          <div className="pt-4 border-t border-[#F0E6E5] text-center space-y-2">
            <p className="text-[11px] text-[#7A7279]">
              Owner Testing / Evaluation:
            </p>
            <button
              type="button"
              onClick={handleFillDemoAdmin}
              className="px-3 py-1.5 rounded-full bg-[#FAF7F5] hover:bg-[#8E3A59]/10 text-[#8E3A59] text-[11px] font-semibold border border-[#F0E6E5] transition-colors cursor-pointer"
            >
              Auto-fill Administrator Credentials
            </button>
          </div>

          <div className="text-center pt-2">
            <Link
              to="/"
              className="text-xs text-[#7A7279] hover:text-[#8E3A59] transition-colors inline-block"
            >
              ← Return to Customer Storefront
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
