import { useEffect } from "react";
import { useLanguage } from "@/lib/language-context";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Radio, Users, CreditCard, LogOut } from "lucide-react";
import { Link } from "wouter";
import logoImage from "@/assets/logo.png";
import { useQuery } from "@tanstack/react-query";
import { type User, type Church } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";

export default function DashboardPage() {
  const { t, language } = useLanguage();
  const { toast } = useToast();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("success") === "true") {
      toast({
        title: language === "es" ? "Pago Exitoso" : "Payment Successful",
        description: language === "es"
          ? "Tu suscripción ha sido activada. ¡Gracias!"
          : "Your subscription has been activated. Thank you!",
      });
      window.history.replaceState({}, "", "/dashboard");
    }
  }, [language, toast]);

  const { data: user } = useQuery<User>({
    queryKey: ["/api/auth/me"],
  });

  const { data: church, isLoading: churchLoading } = useQuery<Church>({
    queryKey: ["/api/church"],
    enabled: !!user,
  });

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20">
            <Link href="/" className="flex items-center gap-2">
              <img src={logoImage} alt="Hablalto" className="h-12" />
              <span className="text-xl font-bold text-[#1e3a5f]">{t.app.name}</span>
            </Link>
            <div className="flex items-center gap-4">
              <LanguageSwitcher />
              <Link href="/">
                <Button variant="ghost" size="icon" data-testid="button-logout">
                  <LogOut className="h-5 w-5" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground" data-testid="text-dashboard-title">
            {t.dashboard.title}
          </h1>
          <p className="text-muted-foreground">
            {t.dashboard.welcome}, {user?.name || "Admin"}
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6 mb-8">
          <Card data-testid="card-church-info">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {t.dashboard.church}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{church?.name || "Your Church"}</p>
            </CardContent>
          </Card>

          <Card data-testid="card-subscription">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {t.dashboard.subscription}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex items-center gap-2">
              <p className="text-2xl font-bold">{church?.planId || "Free"}</p>
              <Badge variant={church?.subscriptionStatus === "active" ? "default" : "secondary"}>
                {church?.subscriptionStatus === "active" ? t.dashboard.active : t.dashboard.inactive}
              </Badge>
            </CardContent>
          </Card>

          <Card data-testid="card-viewers">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {t.admin.viewers}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex items-center gap-2">
              <Users className="h-6 w-6 text-primary" />
              <p className="text-2xl font-bold">0 / {church?.maxViewers || 30}</p>
            </CardContent>
          </Card>
        </div>

        {!churchLoading && (!church?.planId || church?.planId === "pending" || church?.planId === "free" || church?.subscriptionStatus !== "active") && (
          <Card className="mb-6 border-destructive bg-destructive/10" data-testid="card-upgrade-prompt">
            <CardContent className="flex flex-col md:flex-row items-center justify-between gap-4 py-6">
              <div>
                <h3 className="text-lg font-semibold text-foreground">
                  {language === "es" ? "⚠️ Suscripción Requerida" : "⚠️ Subscription Required"}
                </h3>
                <p className="text-muted-foreground">
                  {language === "es" 
                    ? "Debes elegir un plan de pago para usar las funciones de traducción en vivo." 
                    : "You must choose a paid plan to use live translation features."}
                </p>
              </div>
              <Link href="/pricing">
                <Button size="lg" data-testid="button-upgrade-now">
                  {language === "es" ? "Elegir Plan" : "Choose Plan"}
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}

        <div className="grid md:grid-cols-2 gap-6">
          <Card data-testid="card-start-session">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Radio className="h-5 w-5" />
                {t.dashboard.startSession}
              </CardTitle>
              <CardDescription>
                {t.admin.translationLive}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {church?.subscriptionStatus === "active" ? (
                <Link href="/admin">
                  <Button className="w-full" data-testid="button-start-session">
                    {t.dashboard.startSession}
                  </Button>
                </Link>
              ) : (
                <Button className="w-full" disabled data-testid="button-start-session-disabled">
                  {language === "es" ? "Requiere Suscripción" : "Subscription Required"}
                </Button>
              )}
            </CardContent>
          </Card>

          <Card data-testid="card-manage-subscription">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="h-5 w-5" />
                {t.dashboard.manage}
              </CardTitle>
              <CardDescription>
                {t.dashboard.plan}: {church?.planId || "Free"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/pricing">
                <Button variant="outline" className="w-full" data-testid="button-manage-subscription">
                  {t.dashboard.manage}
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        <Card className="mt-6" data-testid="card-recent-sessions">
          <CardHeader>
            <CardTitle>{t.dashboard.recentSessions}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-center py-8 text-muted-foreground">
              <Radio className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>{t.dashboard.noSessions}</p>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
