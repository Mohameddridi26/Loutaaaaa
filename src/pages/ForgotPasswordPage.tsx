import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Dumbbell, ArrowLeft, Mail, Lock, CheckCircle2, AlertCircle, LogIn } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";

type Step = 'email' | 'code' | 'password' | 'success';
const strongPasswordRegex = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

const ForgotPasswordPage = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  // État du formulaire
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendCooldown, setResendCooldown] = useState(45);

  useEffect(() => {
    if (step !== 'code') return;
    if (resendCooldown <= 0) return;

    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(timer);
  }, [step, resendCooldown]);

  // Étape 1: Demander le code
  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    const normalizedEmail = email.trim().toLowerCase();

    try {
      const response = await api.post('/api/auth/forgot-password', { email: normalizedEmail });

      if (response.success) {
        toast({
          title: "Code envoyé",
          description: "Un code a été envoyé à votre email. Il expire dans 10 minutes.",
        });
        setResendCooldown(45);
        setStep('code');
      }
    } catch (err: any) {
      const message = err?.message || 'Erreur lors de l\'envoi du code';
      setError(message);
      toast({ variant: 'destructive', title: 'Erreur', description: message });
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0) return;
    setError('');

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError('Email requis');
      return;
    }

    setIsLoading(true);
    try {
      const response = await api.post('/api/auth/resend-reset-code', { email: normalizedEmail }) as {
        success: boolean;
        cooldownSeconds?: number;
      };

      if (response.success) {
        setResetCode('');
        setResendCooldown(response.cooldownSeconds ?? 45);
        toast({
          title: 'Code renvoyé',
          description: 'Un nouveau code a été envoyé. Utilisez uniquement ce dernier code.',
        });
      }
    } catch (err: any) {
      const message = err?.message || 'Erreur lors du renvoi du code';
      const serverCooldown = err?.data?.cooldownRemainingSeconds;
      if (typeof serverCooldown === 'number' && serverCooldown > 0) {
        setResendCooldown(serverCooldown);
      }
      setError(message);
      toast({ variant: 'destructive', title: 'Erreur', description: message });
    } finally {
      setIsLoading(false);
    }
  };

  // Étape 2: Valider le code et demander le nouveau mot de passe
  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetCode.length !== 6) {
      setError('Le code doit contenir 6 chiffres');
      return;
    }
    setError('');
    const normalizedEmail = email.trim().toLowerCase();

    setIsLoading(true);
    try {
      const response = await api.post('/api/auth/verify-reset-code', {
        email: normalizedEmail,
        resetCode,
      });

      if (response.success) {
        setStep('password');
      }
    } catch (err: any) {
      const message = err?.message || 'Code invalide ou expiré';
      setError(message);
      toast({ variant: 'destructive', title: 'Code invalide', description: message });
    } finally {
      setIsLoading(false);
    }
  };

  // Étape 3: Réinitialiser le mot de passe
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const normalizedEmail = email.trim().toLowerCase();

    if (!strongPasswordRegex.test(newPassword)) {
      setError('Le mot de passe doit contenir au minimum 8 caractères, avec au moins une lettre, un chiffre et un caractère spécial');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Les mots de passe ne correspondent pas');
      return;
    }

    setIsLoading(true);

    try {
      const response = await api.post('/api/auth/reset-password', {
        email: normalizedEmail,
        resetCode,
        newPassword,
      });

      if (response.success) {
        toast({
          title: "Succès",
          description: "Votre mot de passe a été réinitialisé. Vous pouvez maintenant vous connecter.",
        });
        setStep('success');
      }
    } catch (err: any) {
      const message = err?.message || 'Erreur lors de la réinitialisation';
      setError(message);
      toast({ variant: 'destructive', title: 'Erreur', description: message });
    } finally {
      setIsLoading(false);
    }
  };

  const goBack = () => {
    if (step === 'code') setStep('email');
    else if (step === 'password') setStep('code');
    setError('');
  };

  const stepMeta = [
    { key: 'email', label: 'Email' },
    { key: 'code', label: 'Code' },
    { key: 'password', label: 'Nouveau mot de passe' },
  ] as const;

  const stepIndex = step === 'email' ? 0 : step === 'code' ? 1 : step === 'password' ? 2 : 2;

  return (
    <div className="min-h-screen bg-background page-shell">
      <Navbar />
      <main className="pt-24 pb-20">
        <div className="container mx-auto px-4 flex justify-center">
          <div className="glass-card p-8 md:p-10 max-w-md w-full shadow-xl animate-fade-in-up">
            {/* Header */}
            <div className="text-center mb-8 space-y-3">
              <div className="w-16 h-16 bg-primary rounded-2xl flex items-center justify-center mx-auto shadow-[0_0_26px_hsl(43,73%,47%,0.28)]">
                <Dumbbell className="w-8 h-8 text-primary-foreground" />
              </div>
              <p className="section-kicker">Récupération de compte</p>
              <h1 className="font-display text-3xl font-bold tracking-tight leading-tight">
                Réinitialiser <span className="text-gradient-gold">mot de passe</span>
              </h1>
              <p className="section-subtitle">
                {step === 'email' && "Entrez votre email pour recevoir un code"}
                {step === 'code' && "Entrez le code reçu par email"}
                {step === 'password' && "Créez votre nouveau mot de passe"}
                {step === 'success' && "Votre mot de passe a été réinitialisé"}
              </p>
            </div>

            {step !== 'success' && (
              <div className="grid grid-cols-3 gap-2 mb-7">
                {stepMeta.map((item, index) => (
                  <div
                    key={item.key}
                    className={`rounded-xl px-2 py-2 text-[11px] text-center border transition-colors ${
                      index <= stepIndex
                        ? 'border-primary/55 text-primary bg-primary/10'
                        : 'border-border text-muted-foreground bg-secondary/20'
                    }`}
                  >
                    {item.label}
                  </div>
                ))}
              </div>
            )}

            {/* Étape 1: Email */}
            {step === 'email' && (
              <form onSubmit={handleSendCode} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="exemple@fitzone.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={isLoading}
                  />
                </div>

                {error && (
                  <div className="p-3 bg-destructive/10 border border-destructive/30 rounded-lg flex items-start gap-2">
                    <AlertCircle className="w-5 h-5 text-destructive flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-destructive">{error}</p>
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full btn-primary-glow"
                  disabled={isLoading || !email}
                >
                  <Mail className="w-4 h-4 mr-2" />
                  {isLoading ? 'Envoi...' : 'Envoyer le code'}
                </Button>
              </form>
            )}

            {/* Étape 2: Code */}
            {step === 'code' && (
              <form onSubmit={handleVerifyCode} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="code">Code de confirmation</Label>
                  <div className="flex gap-2">
                    <Input
                      id="code"
                      type="text"
                      placeholder="000000"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      maxLength={6}
                      className="text-center text-2xl tracking-widest"
                      disabled={isLoading}
                      required
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Le code est valide pendant 10 minutes
                  </p>
                </div>

                {error && (
                  <div className="p-3 bg-destructive/10 border border-destructive/30 rounded-lg flex items-start gap-2">
                    <AlertCircle className="w-5 h-5 text-destructive flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-destructive">{error}</p>
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full btn-primary-glow"
                  disabled={isLoading || resetCode.length !== 6}
                >
                  Continuer
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={handleResendCode}
                  disabled={isLoading || resendCooldown > 0}
                >
                  {resendCooldown > 0
                    ? `Renvoyer le code (${resendCooldown}s)`
                    : 'Renvoyer le code'}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={goBack}
                  disabled={isLoading}
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Retour
                </Button>
              </form>
            )}

            {/* Étape 3: Nouveau mot de passe */}
            {step === 'password' && (
              <form onSubmit={handleResetPassword} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="newPassword">Nouveau mot de passe</Label>
                  <Input
                    id="newPassword"
                    type="password"
                    placeholder="••••••••"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    disabled={isLoading}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    Minimum 8 caractères avec au moins une lettre, un chiffre et un caractère spécial
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirmer le mot de passe</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={isLoading}
                    required
                  />
                </div>

                {error && (
                  <div className="p-3 bg-destructive/10 border border-destructive/30 rounded-lg flex items-start gap-2">
                    <AlertCircle className="w-5 h-5 text-destructive flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-destructive">{error}</p>
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full btn-primary-glow"
                  disabled={isLoading || !newPassword || !confirmPassword}
                >
                  <Lock className="w-4 h-4 mr-2" />
                  {isLoading ? 'Réinitialisation...' : 'Réinitialiser'}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={goBack}
                  disabled={isLoading}
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Retour
                </Button>
              </form>
            )}

            {/* Étape 4: Succès */}
            {step === 'success' && (
              <div className="space-y-6 text-center animate-scale-in">
                <div className="w-20 h-20 bg-green-500/10 rounded-2xl flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-10 h-10 text-green-500" />
                </div>

                <div>
                  <p className="text-green-600 font-medium mb-2">Réinitialisation réussie</p>
                  <p className="text-sm text-muted-foreground">
                    Votre mot de passe a été mise à jour. Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.
                  </p>
                </div>

                <Button
                  onClick={() => navigate('/login')}
                  className="w-full btn-primary-glow"
                >
                  <LogIn className="w-4 h-4 mr-2" />
                  Aller à la connexion
                </Button>
              </div>
            )}

            {/* Footer */}
            {step !== 'success' && (
              <p className="text-center text-sm text-muted-foreground mt-6">
                Vous êtes connecté ?{" "}
                <Link to="/login" className="text-primary hover:underline">
                  Retour à la connexion
                </Link>
              </p>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default ForgotPasswordPage;
