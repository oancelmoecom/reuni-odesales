import React, { useState } from 'react';
import { Calendar, Lock, ShieldCheck } from 'lucide-react';
import { BrandLogoRS } from './BrandLogoRS';

interface AuthGateProps {
  onGoogleSignIn: () => Promise<void>;
  onLocalLogin: (email: string, password: string) => Promise<void>;
  onLocalRegister: (name: string, email: string, password: string) => Promise<void>;
  isSubmitting: boolean;
  errorMessage: string | null;
}

export function AuthGate({
  onGoogleSignIn,
  onLocalLogin,
  onLocalRegister,
  isSubmitting,
  errorMessage,
}: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (mode === 'register' && !name.trim()) {
      setLocalError('Informe seu nome completo.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setLocalError('Informe um e-mail válido.');
      return;
    }
    if (password.length < 6) {
      setLocalError('A senha deve ter no mínimo 6 caracteres.');
      return;
    }
    try {
      if (mode === 'register') {
        await onLocalRegister(name.trim(), email.trim(), password);
      } else {
        await onLocalLogin(email.trim(), password);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Falha na autenticação.');
    }
  };

  const displayError = localError || errorMessage;

  return (
    <div className="tech-grid-bg flex min-h-screen flex-col justify-center bg-[#060609] px-4 py-10 text-white">
      <div className="tech-card mx-auto grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-2xl lg:grid-cols-12">
        {/* Left editorial technological column */}
        <div className="relative flex flex-col justify-between border-b border-white/10 bg-[#08090f]/90 p-8 lg:col-span-6 lg:border-r lg:border-b-0 lg:p-10">
          <div>
            <div className="flex items-center gap-3.5">
              <BrandLogoRS size="lg" />
              <span className="font-gothic text-3xl text-[#F5C451] drop-shadow-[0_0_12px_rgba(245,196,81,0.35)]">
                Reunião de Sales
              </span>
            </div>

            <h1 className="mt-8 font-display text-3xl font-semibold leading-tight text-white">
              Central tecnológica de reuniões, fechamentos e faturamento líquido.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-zinc-300">
              Organize suas reuniões comerciais de 2026 a 2030, bloqueie conflitos de horário,
              confirme vendas aprovadas ou não aprovadas e acompanhe tudo com precisão em qualquer
              tela.
            </p>
          </div>

          <div className="mt-8 space-y-4 border-t border-white/10 pt-6">
            <div className="flex items-start gap-3">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#10F29A]" />
              <div>
                <p className="text-sm font-medium text-white">Agenda 2026–2030 & Google Calendar</p>
                <p className="text-xs text-zinc-400">
                  Conecte sua conta Google ou configure sua agenda direto pelo celular.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#F5C451]" />
              <div>
                <p className="text-sm font-medium text-white">Conta individual e segura</p>
                <p className="text-xs text-zinc-400">
                  Entre ou crie sua conta com Google ou e-mail e senha sem complicação.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right authentication column */}
        <div className="flex flex-col justify-center bg-[#0c0d13] p-8 lg:col-span-6 lg:p-10">
          <div className="mb-5">
            <h2 className="font-display text-xl font-semibold text-white">
              {mode === 'register' ? 'Criar Nova Conta' : 'Acessar Painel'}
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              {mode === 'register'
                ? 'Crie sua conta com o Google ou preencha seus dados abaixo.'
                : 'Entre com sua conta Google ou com seu e-mail e senha.'}
            </p>
          </div>

          {/* Mode tabs */}
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#060609] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setLocalError(null);
              }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-all ${
                mode === 'login'
                  ? 'bg-[#F5C451] text-[#060609] shadow-[0_0_16px_rgba(245,196,81,0.25)]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setLocalError(null);
              }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-all ${
                mode === 'register'
                  ? 'bg-[#F5C451] text-[#060609] shadow-[0_0_16px_rgba(245,196,81,0.25)]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Criar Conta
            </button>
          </div>

          {/* Official Google Sign-In / Create Account Button */}
          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={isSubmitting}
            className="gsi-material-button"
          >
            <div className="gsi-material-button-content-wrapper">
              <div className="gsi-material-button-icon">
                <svg
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  style={{ display: 'block' }}
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                  <path fill="none" d="M0 0h48v48H0z" />
                </svg>
              </div>
              <span className="gsi-material-button-contents">
                {mode === 'register' ? 'Criar conta com Google' : 'Entrar com Google'}
              </span>
            </div>
          </button>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-xs text-zinc-500">ou use seu e-mail e senha</span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Nome completo
                </label>
                <input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome"
                  className="w-full rounded-lg border border-white/10 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#F5C451] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="mb-1.5 block text-xs font-medium text-zinc-300">
                E-mail
              </label>
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@empresa.com"
                className="w-full rounded-lg border border-white/10 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#F5C451] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="mb-1.5 block text-xs font-medium text-zinc-300">
                Senha
              </label>
              <input
                id="auth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full rounded-lg border border-white/10 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#F5C451] focus:outline-none"
              />
            </div>

            {displayError && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
              >
                {displayError}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#F5C451] px-4 py-2.5 text-sm font-semibold text-[#060609] shadow-[0_0_20px_rgba(245,196,81,0.22)] transition-all hover:bg-[#ffd56b] disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {isSubmitting
                ? 'Autenticando...'
                : mode === 'register'
                  ? 'Criar Conta Privada'
                  : 'Entrar no Sistema'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
