import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Html5QrcodeScanner } from "html5-qrcode";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, CheckCircle2, XCircle } from "lucide-react";

const SCANNER_CONTAINER_ID = "scan-badge-qr-reader";

const ScanBadgePage = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);
  const [passageType, setPassageType] = useState<"ENTREE" | "SORTIE">("ENTREE");
  const [lastScan, setLastScan] = useState<{ nom: string; success: boolean; passageType: "ENTREE" | "SORTIE"; scannedAt?: string } | null>(null);

  useEffect(() => {
    const container = document.getElementById(SCANNER_CONTAINER_ID);
    if (!container) return;

    const scanner = new Html5QrcodeScanner(
      SCANNER_CONTAINER_ID,
      {
        fps: 10,
        qrbox: { width: 260, height: 260 },
        aspectRatio: 1,
      },
      false
    );

    scanner.render(
      (decodedText) => {
        let userId: string | null = null;
        try {
          const data = JSON.parse(decodedText) as { userId?: string };
          userId = data.userId || null;
        } catch {
          userId = decodedText.trim() || null;
        }
        if (!userId) {
          toast({
            variant: "destructive",
            title: "QR invalide",
            description: "Le QR code ne contient pas d'identifiant membre.",
          });
          return;
        }

        api
          .post<{ success: boolean; message?: string; presence?: { membreNom: string; passageType: "ENTREE" | "SORTIE"; scannedAt: string } }>("/api/presences", {
            userId,
            passageType,
          })
          .then((res) => {
            if (res.success) {
              const nom = res.presence?.membreNom || "Membre";
              const type = res.presence?.passageType ?? passageType;
              const typeLabel = type === "SORTIE" ? "Sortie" : "Entrée";
              setLastScan({ nom, success: true, passageType: type, scannedAt: res.presence?.scannedAt });
              toast({
                title: `${typeLabel} enregistrée`,
                description: `${nom} — bien reçu.`,
              });
            } else {
              setLastScan({ nom: "?", success: false, passageType });
              toast({
                variant: "destructive",
                title: "Erreur",
                description: res.message || "Impossible d'enregistrer le passage.",
              });
            }
          })
          .catch(() => {
            setLastScan({ nom: "?", success: false, passageType });
            toast({
              variant: "destructive",
              title: "Erreur",
              description: "Service indisponible.",
            });
          });
      },
      () => {}
    );

    scannerRef.current = scanner;
    return () => {
      scanner.clear().catch(() => {});
      scannerRef.current = null;
    };
  }, [toast, passageType]);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-20">
        <div className="container mx-auto px-4 lg:px-8 max-w-2xl">
          <Button variant="ghost" className="mb-6 gap-2" onClick={() => navigate(-1)}>
            <ArrowLeft className="w-4 h-4" />
            Retour
          </Button>
          <Card>
            <CardHeader>
              <CardTitle>Scanner le badge membre</CardTitle>
              <CardDescription>
                Cadrez le QR code du membre dans le cadre pour enregistrer son passage.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
                <span className="text-sm text-muted-foreground mr-2">Type de passage :</span>
                <Button
                  type="button"
                  variant={passageType === "ENTREE" ? "default" : "outline"}
                  onClick={() => setPassageType("ENTREE")}
                >
                  Entrée
                </Button>
                <Button
                  type="button"
                  variant={passageType === "SORTIE" ? "default" : "outline"}
                  onClick={() => setPassageType("SORTIE")}
                >
                  Sortie
                </Button>
              </div>

              {lastScan && (
                <div
                  className={`flex items-center gap-2 rounded-lg p-3 ${
                    lastScan.success ? "bg-green-500/10 text-green-700 dark:text-green-400" : "bg-destructive/10 text-destructive"
                  }`}
                >
                  {lastScan.success ? (
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 shrink-0" />
                  )}
                  <span className="text-sm font-medium">
                    {lastScan.success
                      ? `${lastScan.passageType === "SORTIE" ? "Sortie" : "Entrée"} enregistrée : ${lastScan.nom}${lastScan.scannedAt ? ` (${new Date(lastScan.scannedAt).toLocaleString("fr-FR")})` : ""}`
                      : "Échec de l'enregistrement"}
                  </span>
                </div>
              )}
              <div id={SCANNER_CONTAINER_ID} className="rounded-xl overflow-hidden" />
            </CardContent>
          </Card>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default ScanBadgePage;
