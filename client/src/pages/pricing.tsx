import { useState } from "react";
import { useLanguage } from "@/lib/language-context";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Check, CreditCard, Loader2 } from "lucide-react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import Footer from "@/components/footer";
import logoImage from "@/assets/logo.png";
import PayPalButton from "@/components/PayPalButton";
import { useToast } from "@/hooks/use-toast";

const PLAN_PRODUCT_NAMES: Record<string, string> = {
  basic: "Hablalto Basic",
  pro: "Hablalto Pro",
  unlimited: "Hablalto Unlimited",
};

export default function PricingPage() {
  const { t, language } = useLanguage();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [loadingStripe, setLoadingStripe] = useState<string | null>(null);

  const { data: user } = useQuery({
    queryKey: ["/api/auth/me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      if (res.status === 401) return null;
      if (!res.ok) throw new Error("Failed to fetch user");
      return await res.json();
    },
    retry: false,
  });

  const { data: stripePrices, isLoading: stripePricesLoading } = useQuery<{ data: any[] }>({
    queryKey: ["/api/stripe/prices"],
  });

  const planKeyToPriceId = (planKey: string, amount: string): string | null => {
    if (!stripePrices?.data) return null;
    const amountInCents = parseInt(amount) * 100;
    const expectedProductName = PLAN_PRODUCT_NAMES[planKey];
    const price = stripePrices.data.find(
      (p: any) =>
        p.unit_amount === amountInCents &&
        p.active &&
        p.product_name === expectedProductName
    );
    if (price) return price.id;
    const fallback = stripePrices.data.find(
      (p: any) => p.unit_amount === amountInCents && p.active
    );
    return fallback?.id || null;
  };

  const handleStripeCheckout = async (planKey: string, amount: string) => {
    if (!user) {
      setLocation("/auth");
      return;
    }

    const priceId = planKeyToPriceId(planKey, amount);
    if (!priceId) {
      toast({
        title: language === "es" ? "Error" : "Error",
        description: language === "es"
          ? "No se pudo encontrar el precio. Intenta de nuevo."
          : "Could not find the price. Please try again.",
        variant: "destructive",
      });
      return;
    }

    const checkoutWindow = window.open('about:blank', '_blank');
    
    setLoadingStripe(planKey);
    try {
      const response = await fetch("/api/stripe/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priceId }),
        credentials: "include",
      });

      const data = await response.json();
      if (data.url) {
        if (checkoutWindow && !checkoutWindow.closed) {
          checkoutWindow.location.href = data.url;
        } else {
          window.location.href = data.url;
        }
      } else {
        if (checkoutWindow) checkoutWindow.close();
        throw new Error(data.error || "Failed to create checkout session");
      }
    } catch (error: any) {
      if (checkoutWindow) checkoutWindow.close();
      toast({
        title: language === "es" ? "Error" : "Error",
        description: error.message || (language === "es" ? "Error al procesar el pago" : "Payment processing error"),
        variant: "destructive",
      });
    } finally {
      setLoadingStripe(null);
    }
  };

  const plans = [
    {
      key: "basic",
      name: t.pricing.basic.name,
      price: t.pricing.basic.price,
      amount: "30",
      period: t.pricing.basic.period,
      features: t.pricing.basic.features,
      popular: false,
    },
    {
      key: "pro",
      name: t.pricing.pro.name,
      price: t.pricing.pro.price,
      amount: "50",
      period: t.pricing.pro.period,
      features: t.pricing.pro.features,
      popular: true,
    },
    {
      key: "unlimited",
      name: t.pricing.enterprise.name,
      price: t.pricing.enterprise.price,
      amount: "80",
      period: t.pricing.enterprise.period,
      features: t.pricing.enterprise.features,
      popular: false,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20">
            <Link href="/" className="flex items-center gap-2">
              <img src={logoImage} alt="Hablalto" className="h-12" />
              <span className="text-xl font-bold text-[#1e3a5f]">{t.app.name}</span>
            </Link>
            <div className="flex items-center gap-4">
              <LanguageSwitcher />
              <Link href="/auth">
                <Button data-testid="button-login">{t.nav.login}</Button>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold text-foreground mb-4" data-testid="text-pricing-title">
            {t.pricing.title}
          </h1>
          <p className="text-xl text-muted-foreground">
            {t.pricing.subtitle}
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {plans.map((plan, index) => (
            <Card 
              key={plan.key} 
              className={`relative ${plan.popular ? "border-primary shadow-lg" : ""}`}
              data-testid={`card-plan-${index}`}
            >
              {plan.popular && (
                <Badge className="absolute -top-3 left-1/2 -translate-x-1/2" data-testid="badge-popular">
                  Popular
                </Badge>
              )}
              <CardHeader className="text-center">
                <CardTitle className="text-2xl">{plan.name}</CardTitle>
                <CardDescription>
                  <span className="text-4xl font-bold text-foreground">{plan.price}</span>
                  <span className="text-muted-foreground">{plan.period}</span>
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3">
                  {plan.features.map((feature, featureIndex) => (
                    <li key={featureIndex} className="flex items-center gap-2">
                      <Check className="h-5 w-5 text-primary" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
              <CardFooter className="flex flex-col gap-3">
                {user ? (
                  <>
                    <p className="text-xs text-muted-foreground text-center w-full">
                      {language === "es" ? "Elige tu método de pago:" : "Choose your payment method:"}
                    </p>
                    <Button
                      className="w-full bg-[#635bff] text-white border-[#635bff]"
                      onClick={() => handleStripeCheckout(plan.key, plan.amount)}
                      disabled={loadingStripe === plan.key || stripePricesLoading}
                      data-testid={`button-stripe-${plan.key}`}
                    >
                      {loadingStripe === plan.key ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          {language === "es" ? "Procesando..." : "Processing..."}
                        </>
                      ) : (
                        <>
                          <CreditCard className="mr-2 h-4 w-4" />
                          {language === "es" ? "Pagar con Tarjeta" : "Pay with Card"}
                        </>
                      )}
                    </Button>
                    <PayPalButton
                      amount={plan.amount}
                      currency="USD"
                      intent="CAPTURE"
                      buttonId={`plan-${plan.key}`}
                    />
                  </>
                ) : (
                  <Button
                    className="w-full"
                    onClick={() => setLocation("/auth")}
                    data-testid={`button-signup-${plan.key}`}
                  >
                    {language === "es" ? "Registrarse para Suscribirse" : "Sign Up to Subscribe"}
                  </Button>
                )}
              </CardFooter>
            </Card>
          ))}
        </div>

        <div className="mt-16 text-center">
          <p className="text-muted-foreground mb-4">
            {language === "es" ? "¿Tienes preguntas? Estamos aquí para ayudarte." : "Have questions? We're here to help."}
          </p>
          <Link href="/contact">
            <Button variant="outline" data-testid="button-contact-us">
              {t.pricing.contactUs}
            </Button>
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}
