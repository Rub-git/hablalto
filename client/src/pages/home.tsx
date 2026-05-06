import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Languages, Mic, Users, Radio, ChevronRight, Globe, Smartphone, Zap } from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import { LanguageSwitcher } from "@/components/language-switcher";
import Footer from "@/components/footer";
import logoImage from "@/assets/logo.png";

export default function HomePage() {
  const { t } = useLanguage();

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
              <Link href="/pricing" className="hidden sm:block">
                <Button variant="ghost" data-testid="link-pricing">{t.nav.pricing}</Button>
              </Link>
              <LanguageSwitcher />
              <Link href="/auth">
                <Button data-testid="button-login">{t.nav.login}</Button>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-accent/10" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[800px] bg-primary/5 rounded-full blur-3xl" />
        
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="text-center space-y-6">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight" data-testid="text-hero-title">
              {t.home.title}
            </h1>
            
            <p className="max-w-2xl mx-auto text-lg sm:text-xl text-muted-foreground" data-testid="text-hero-description">
              {t.home.subtitle}
            </p>

            <div className="flex flex-col sm:flex-row flex-wrap gap-4 justify-center pt-4">
              <Link href="/auth">
                <Button data-testid="link-get-started" size="lg" className="w-full sm:w-auto">
                  {t.home.getStarted}
                  <ChevronRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <Link href="/viewer">
                <Button data-testid="link-viewer" size="lg" variant="outline" className="w-full sm:w-auto">
                  <Languages className="mr-2 h-5 w-5" />
                  {t.nav.viewer}
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>

      <section className="py-16 sm:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold" data-testid="text-features">{t.home.features.title}</h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card className="text-center" data-testid="card-feature-1">
              <CardHeader>
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mx-auto mb-2">
                  <Zap className="h-6 w-6 text-primary" />
                </div>
                <CardTitle className="text-lg">{t.home.features.realTime}</CardTitle>
                <CardDescription>{t.home.features.realTimeDesc}</CardDescription>
              </CardHeader>
            </Card>

            <Card className="text-center" data-testid="card-feature-2">
              <CardHeader>
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mx-auto mb-2">
                  <Globe className="h-6 w-6 text-primary" />
                </div>
                <CardTitle className="text-lg">{t.home.features.multiLanguage}</CardTitle>
                <CardDescription>{t.home.features.multiLanguageDesc}</CardDescription>
              </CardHeader>
            </Card>

            <Card className="text-center" data-testid="card-feature-3">
              <CardHeader>
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mx-auto mb-2">
                  <Smartphone className="h-6 w-6 text-primary" />
                </div>
                <CardTitle className="text-lg">{t.home.features.noApp}</CardTitle>
                <CardDescription>{t.home.features.noAppDesc}</CardDescription>
              </CardHeader>
            </Card>

            <Card className="text-center" data-testid="card-feature-4">
              <CardHeader>
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mx-auto mb-2">
                  <Users className="h-6 w-6 text-primary" />
                </div>
                <CardTitle className="text-lg">{t.home.features.easy}</CardTitle>
                <CardDescription>{t.home.features.easyDesc}</CardDescription>
              </CardHeader>
            </Card>
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-24 bg-muted/30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold" data-testid="text-how-it-works">{t.home.howItWorks.title}</h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card className="relative overflow-hidden" data-testid="card-step-1">
              <div className="absolute top-4 left-4 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
                1
              </div>
              <CardHeader className="pt-14">
                <Mic className="h-8 w-8 text-primary mb-2" />
                <CardDescription>{t.home.howItWorks.step1}</CardDescription>
              </CardHeader>
            </Card>

            <Card className="relative overflow-hidden" data-testid="card-step-2">
              <div className="absolute top-4 left-4 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
                2
              </div>
              <CardHeader className="pt-14">
                <Radio className="h-8 w-8 text-primary mb-2" />
                <CardDescription>{t.home.howItWorks.step2}</CardDescription>
              </CardHeader>
            </Card>

            <Card className="relative overflow-hidden" data-testid="card-step-3">
              <div className="absolute top-4 left-4 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
                3
              </div>
              <CardHeader className="pt-14">
                <Languages className="h-8 w-8 text-primary mb-2" />
                <CardDescription>{t.home.howItWorks.step3}</CardDescription>
              </CardHeader>
            </Card>

            <Card className="relative overflow-hidden" data-testid="card-step-4">
              <div className="absolute top-4 left-4 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
                4
              </div>
              <CardHeader className="pt-14">
                <Smartphone className="h-8 w-8 text-primary mb-2" />
                <CardDescription>{t.home.howItWorks.step4}</CardDescription>
              </CardHeader>
            </Card>
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <Card className="bg-primary text-primary-foreground p-8 sm:p-12" data-testid="card-cta">
            <CardContent className="p-0 space-y-6">
              <h2 className="text-2xl sm:text-3xl font-bold">
                {t.home.getStarted}
              </h2>
              <Link href="/pricing">
                <Button size="lg" variant="secondary" className="mt-4" data-testid="button-view-pricing">
                  {t.nav.pricing}
                  <ChevronRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </section>

      <Footer />
    </div>
  );
}
