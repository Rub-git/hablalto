import { Link } from "wouter";
import { useLanguage } from "@/lib/language-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LanguageSwitcher } from "@/components/language-switcher";
import Footer from "@/components/footer";
import { ArrowLeft } from "lucide-react";

export default function TermsPage() {
  const { t } = useLanguage();

  const sections = [
    { key: "acceptance", data: t.terms.sections.acceptance },
    { key: "service", data: t.terms.sections.service },
    { key: "accounts", data: t.terms.sections.accounts },
    { key: "payment", data: t.terms.sections.payment },
    { key: "usage", data: t.terms.sections.usage },
    { key: "accuracy", data: t.terms.sections.accuracy },
    { key: "liability", data: t.terms.sections.liability },
    { key: "changes", data: t.terms.sections.changes },
    { key: "contact", data: t.terms.sections.contact },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/">
              <Button variant="ghost" size="sm" data-testid="link-back-home">
                <ArrowLeft className="h-4 w-4 mr-2" />
                {t.common.back}
              </Button>
            </Link>
            <span className="text-xl font-bold text-primary">{t.app.name}</span>
          </div>
          <LanguageSwitcher />
        </div>
      </header>

      <main className="flex-1 container mx-auto px-4 py-12">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-12">
            <h1 className="text-4xl font-bold mb-4" data-testid="text-terms-title">{t.terms.title}</h1>
            <p className="text-muted-foreground">{t.terms.lastUpdated}: January 2025</p>
          </div>

          <div className="space-y-6">
            {sections.map(({ key, data }) => (
              <Card key={key}>
                <CardHeader>
                  <CardTitle className="text-lg">{data.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground leading-relaxed">{data.content}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
