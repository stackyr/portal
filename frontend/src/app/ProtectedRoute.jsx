import React from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { canAccessRoute } from '../utils/permissions';
import LiquidGlassCard from '../components/glass/LiquidGlassCard';
import WaterPillButton from '../components/glass/WaterPillButton';
import { AppSplashLoader } from '../components/ui/LoadingSkeleton';

export default function ProtectedRoute({ children, roles, permissions, division }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  if (loading) {
    return (
      <AppSplashLoader
        title="Initializing STACKYR OS"
        subtitle="Verifying session cookies, clearance & division scope..."
      />
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!canAccessRoute(user, { roles, permissions, division })) {
    return (
      <LiquidGlassCard className="max-w-lg mx-auto my-12 p-8 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-full flex items-center justify-center bg-red-500/15 border border-red-400/35 text-red-400">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold text-[var(--text-primary)]">Access Restricted</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Role <strong>{user.role}</strong> ({user.division} division) does not have clearance to access this module.
        </p>
        <WaterPillButton onClick={() => navigate('/dashboard')}>Return to Dashboard</WaterPillButton>
      </LiquidGlassCard>
    );
  }

  return children;
}
