'use client';
import Link from 'next/link';
import { ReactNode } from 'react';
import { useAuth } from './Providers';

export function Head({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return <div className="pg" style={{ maxWidth: 'none', marginBottom: 20 }}><h1>{title}</h1>{sub && <p style={{ margin: 0, color: 'var(--mut)' }}>{sub}</p>}{children}</div>;
}
/** Renders children only for signed-in users, otherwise a sign-in prompt. */
export function NeedAuth({ what, children }: { what: string; children: ReactNode }) {
  const { ready, user } = useAuth();
  if (!ready) return <p className="empty">Loading…</p>;
  if (!user) return <div className="empty"><p>Sign in to see {what}.</p><Link className="tipb" href="/login" style={{ textDecoration: 'none' }}>Sign in</Link></div>;
  return <>{children}</>;
}
