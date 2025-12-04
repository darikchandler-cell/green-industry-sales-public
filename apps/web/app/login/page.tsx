'use client';

import { useState, Suspense, useEffect } from 'react';
import { signIn, getSession } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const callbackUrl = searchParams.get('callbackUrl') || '/dashboard';
  
  // Check for error in URL (from NextAuth redirect)
  useEffect(() => {
    const urlError = searchParams.get('error');
    if (urlError) {
      if (urlError === 'CredentialsSignin') {
        setError('Invalid email or password');
      } else {
        setError('Authentication failed. Please try again.');
      }
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await signIn('credentials', {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setError('Invalid email or password');
        setLoading(false);
        return;
      }

      if (result?.ok) {
        // Wait a moment for session to be established, then verify and redirect
        await new Promise(resolve => setTimeout(resolve, 500));
        
        const session = await getSession();
        if (session) {
          window.location.href = callbackUrl;
        } else {
          setError('Session not established. Please try again.');
          setLoading(false);
        }
      } else {
        setError('An unexpected error occurred');
        setLoading(false);
      }
            } catch (err) {
              // Error is already logged by auth system
              setError('An error occurred. Please try again.');
              setLoading(false);
            }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-secondary/5 to-transparent" />
      <div className="w-full max-w-md p-8 bg-card rounded-lg shadow-lg border border-border relative z-10">
        <div className="flex flex-col items-center mb-6">
          <Image
            src="/logo.svg"
            alt="Revnitic Light Logo"
            width={64}
            height={64}
            className="flex-shrink-0 mb-4"
            priority
          />
          <h1 className="text-3xl font-bold mb-2 text-center bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            Revnitic Light
          </h1>
          <p className="text-sm text-muted-foreground text-center">Business Intelligence Platform</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-foreground mb-2">
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
              placeholder="Enter your email"
              required
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-foreground mb-2">
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
              placeholder="Enter your password"
              required
            />
          </div>
          {error && (
            <div className="text-destructive text-sm">{error}</div>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-primary to-secondary text-primary-foreground py-2 px-4 rounded-md hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed font-medium shadow-md"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-full max-w-md p-8 bg-card rounded-lg shadow-lg border border-border">
          <div className="flex flex-col items-center">
            <Image
              src="/logo.svg"
              alt="Revnitic Light Logo"
              width={64}
              height={64}
              className="flex-shrink-0 mb-4"
              priority
            />
            <h1 className="text-3xl font-bold mb-2 text-center bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
              Revnitic Light
            </h1>
            <p className="text-sm text-muted-foreground text-center">Loading...</p>
          </div>
        </div>
      </div>
    }>
      <LoginForm />
    </Suspense>
  );
}

