'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Box, CircularProgress } from '@mui/material';
import { useAuth } from './auth-context';

interface AuthGuardProps extends ChildrenProps {
  redirectTo?: string;
  fallback?: ReactNode;
}

export function AuthGuard({ children, redirectTo = '/auth', fallback }: AuthGuardProps) {
  const { user, status, isLoading } = useAuth();
  const router = useRouter();
  const loading = isLoading || status === 'loading' || status === 'idle';

  useEffect(() => {
    if (!loading && !user) {
      router.replace(redirectTo);
    }
  }, [loading, user, redirectTo, router]);

  if (loading) {
    return fallback ? (
      <>{fallback}</>
    ) : (
      <Box display="flex" alignItems="center" justifyContent="center" minHeight="50vh">
        <CircularProgress size={32} />
      </Box>
    );
  }

  if (!user) {
    return fallback ? <>{fallback}</> : null;
  }

  return <>{children}</>;
}
