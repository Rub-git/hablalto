import { Link } from "wouter";
import { useLanguage } from "@/lib/language-context";

export default function Footer() {
  const { t } = useLanguage();

  return (
    <footer className="border-t bg-muted/30">
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          <div className="col-span-2 md:col-span-1">
            <Link href="/">
              <span className="text-xl font-bold text-primary cursor-pointer">{t.app.name}</span>
            </Link>
            <p className="mt-2 text-sm text-muted-foreground">{t.footer.tagline}</p>
          </div>

          <div>
            <h3 className="font-semibold mb-3">{t.footer.company}</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/">
                  <span className="text-muted-foreground hover:text-foreground cursor-pointer" data-testid="link-footer-home">
                    {t.nav.home}
                  </span>
                </Link>
              </li>
              <li>
                <Link href="/pricing">
                  <span className="text-muted-foreground hover:text-foreground cursor-pointer" data-testid="link-footer-pricing">
                    {t.nav.pricing}
                  </span>
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-semibold mb-3">{t.footer.legal}</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/privacy">
                  <span className="text-muted-foreground hover:text-foreground cursor-pointer" data-testid="link-footer-privacy">
                    {t.footer.privacy}
                  </span>
                </Link>
              </li>
              <li>
                <Link href="/terms">
                  <span className="text-muted-foreground hover:text-foreground cursor-pointer" data-testid="link-footer-terms">
                    {t.footer.terms}
                  </span>
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-semibold mb-3">{t.footer.support}</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/contact">
                  <span className="text-muted-foreground hover:text-foreground cursor-pointer" data-testid="link-footer-contact">
                    {t.footer.contact}
                  </span>
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t text-center text-sm text-muted-foreground">
          {t.footer.copyright}
        </div>
      </div>
    </footer>
  );
}
