import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/auth-context";
import { BrandLogo } from "./BrandLogo";
import { LoadingLabel, RequestFeedback } from "./RequestFeedback";

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const { user, loading, sessionError, retrySession } = useAuth();
  const location = useLocation();

  if (loading || (!user && sessionError)) {
    return (
      <div className="min-h-screen bg-[#0D0E12] flex flex-col items-center justify-center text-[#A1A1AA] gap-4">
        <BrandLogo variant="mark" size="lg" />
        {loading ? <LoadingLabel>Restoring your session…</LoadingLabel> :
          <RequestFeedback label="Restoring your session…" error={sessionError} retry={retrySession} />}
      </div>
    );
  }

  if (!user) {
    const redirectTarget = encodeURIComponent(`${location.pathname}${location.search}${location.hash}`);
    return <Navigate to={`/signin?redirect=${redirectTarget}`} state={{ from: location }} replace />;
  }

  return <>{children}</>;
};
