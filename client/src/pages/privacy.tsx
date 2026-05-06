import { Link } from "wouter";
import { useLanguage } from "@/lib/language-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LanguageSwitcher } from "@/components/language-switcher";
import Footer from "@/components/footer";
import { ArrowLeft } from "lucide-react";

export default function PrivacyPage() {
  const { t } = useLanguage();

  const sections = [
    { key: "intro", data: t.privacy.sections.intro },
    { key: "collect", data: t.privacy.sections.collect },
    { key: "use", data: t.privacy.sections.use },
    { key: "share", data: t.privacy.sections.share },
    { key: "security", data: t.privacy.sections.security },
    { key: "rights", data: t.privacy.sections.rights },
    { key: "contact", data: t.privacy.sections.contact },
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
            <h1 className="text-4xl font-bold mb-4" data-testid="text-privacy-title">{t.privacy.title}</h1>
            <p className="text-muted-foreground">{t.privacy.lastUpdated}: January 2025</p>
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
