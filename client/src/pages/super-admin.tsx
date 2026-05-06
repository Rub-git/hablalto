import { useState } from "react";
import { useLanguage } from "@/lib/language-context";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LogOut, Church, Users, DollarSign, Lock } from "lucide-react";
import { Link } from "wouter";
import logoImage from "@/assets/logo.png";
import { useQuery } from "@tanstack/react-query";
import { type Church as ChurchType } from "@shared/schema";

export default function SuperAdminPage() {
  const { language } = useLanguage();
  const [adminKey, setAdminKey] = useState("");
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const { data: churches, isLoading, refetch, error } = useQuery<ChurchType[]>({
    queryKey: ["/api/admin/churches", adminKey],
    queryFn: async () => {
      const res = await fetch(`/api/admin/churches?key=${adminKey}`);
      if (!res.ok) {
        throw new Error("Access denied");
      }
      return res.json();
    },
    enabled: isAuthenticated,
  });

  const handleLogin = () => {
    setIsAuthenticated(true);
    refetch();
  };

  const activeSubscriptions = churches?.filter(c => c.subscriptionStatus === "active").length || 0;
  const pendingSubscriptions = churches?.filter(c => c.subscriptionStatus !== "active").length || 0;

  const getPlanBadgeVariant = (planId: string) => {
    switch (planId) {
      case "basic": return "secondary";
      case "pro": return "default";
      case "unlimited": return "default";
      default: return "outline";
    }
  };

  const getStatusBadgeVariant = (status: string | null) => {
    return status === "active" ? "default" : "destructive";
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20">
            <Link href="/" className="flex items-center gap-2">
              <img src={logoImage} alt="Hablalto" className="h-12" />
              <span className="text-xl font-bold text-[#1e3a5f]">Hablalto Admin</span>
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
        {!isAuthenticated ? (
          <div className="max-w-md mx-auto mt-20">
            <Card>
              <CardHeader className="text-center">
                <Lock className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <CardTitle>
                  {language === "es" ? "Acceso de Administrador" : "Admin Access"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  type="password"
                  placeholder={language === "es" ? "Clave de administrador" : "Admin key"}
                  value={adminKey}
                  onChange={(e) => setAdminKey(e.target.value)}
                  data-testid="input-admin-key"
                />
                <Button className="w-full" onClick={handleLogin} data-testid="button-admin-login">
                  {language === "es" ? "Acceder" : "Access"}
                </Button>
                {error && (
                  <p className="text-destructive text-center text-sm">
                    {language === "es" ? "Clave incorrecta" : "Invalid key"}
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        ) : (
          <>
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground" data-testid="text-super-admin-title">
            {language === "es" ? "Panel de Super Administrador" : "Super Admin Panel"}
          </h1>
          <p className="text-muted-foreground">
            {language === "es" ? "Ver todas las iglesias registradas" : "View all registered churches"}
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6 mb-8">
          <Card data-testid="card-total-churches">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <Church className="h-4 w-4" />
                {language === "es" ? "Total de Iglesias" : "Total Churches"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">{churches?.length || 0}</p>
            </CardContent>
          </Card>

          <Card data-testid="card-active-subscriptions">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <DollarSign className="h-4 w-4" />
                {language === "es" ? "Suscripciones Activas" : "Active Subscriptions"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-green-600">{activeSubscriptions}</p>
            </CardContent>
          </Card>

          <Card data-testid="card-pending-subscriptions">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <Users className="h-4 w-4" />
                {language === "es" ? "Pendientes de Pago" : "Pending Payment"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-orange-600">{pendingSubscriptions}</p>
            </CardContent>
          </Card>
        </div>

        <Card data-testid="card-churches-table">
          <CardHeader>
            <CardTitle>
              {language === "es" ? "Iglesias Registradas" : "Registered Churches"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8 text-muted-foreground">
                {language === "es" ? "Cargando..." : "Loading..."}
              </div>
            ) : churches && churches.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{language === "es" ? "Nombre" : "Name"}</TableHead>
                    <TableHead>{language === "es" ? "Email Admin" : "Admin Email"}</TableHead>
                    <TableHead>{language === "es" ? "Plan" : "Plan"}</TableHead>
                    <TableHead>{language === "es" ? "Estado" : "Status"}</TableHead>
                    <TableHead>{language === "es" ? "Max Viewers" : "Max Viewers"}</TableHead>
                    <TableHead>{language === "es" ? "Fecha Registro" : "Registration Date"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {churches.map((church) => (
                    <TableRow key={church.id} data-testid={`row-church-${church.id}`}>
                      <TableCell className="font-medium">{church.name}</TableCell>
                      <TableCell>{church.adminEmail}</TableCell>
                      <TableCell>
                        <Badge variant={getPlanBadgeVariant(church.planId)}>
                          {church.planId === "pending" 
                            ? (language === "es" ? "Sin Plan" : "No Plan") 
                            : church.planId.charAt(0).toUpperCase() + church.planId.slice(1)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getStatusBadgeVariant(church.subscriptionStatus)}>
                          {church.subscriptionStatus === "active" 
                            ? (language === "es" ? "Activo" : "Active")
                            : (language === "es" ? "Inactivo" : "Inactive")}
                        </Badge>
                      </TableCell>
                      <TableCell>{church.maxViewers}</TableCell>
                      <TableCell>
                        {new Date(church.createdAt).toLocaleDateString(language === "es" ? "es-ES" : "en-US")}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <Church className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>{language === "es" ? "No hay iglesias registradas" : "No churches registered"}</p>
              </div>
            )}
          </CardContent>
        </Card>
          </>
        )}
      </main>
    </div>
  );
}
