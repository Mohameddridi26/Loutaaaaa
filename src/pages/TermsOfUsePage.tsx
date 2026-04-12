import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const TermsOfUsePage = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-20">
        <div className="container mx-auto px-4 lg:px-8 max-w-4xl">
          <div className="glass-card p-6 md:p-10 space-y-6">
            <h1 className="font-display text-3xl md:text-4xl font-bold">Conditions d'utilisation</h1>
            <p className="text-muted-foreground">
              Derniere mise a jour: 12 avril 2026
            </p>

            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold">1. Objet</h2>
              <p className="text-muted-foreground">
                Ces conditions encadrent l'acces au site et aux services de la salle FITZONE,
                y compris l'inscription, la gestion d'abonnement, les reservations et les paiements.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold">2. Compte utilisateur</h2>
              <p className="text-muted-foreground">
                L'utilisateur est responsable de l'exactitude des informations fournies et de la confidentialite
                de ses identifiants. Toute activite effectuee via le compte est presumee realisee par son titulaire.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold">3. Abonnements et paiements</h2>
              <p className="text-muted-foreground">
                Les tarifs affiches peuvent evoluer. Les paiements sont traites via des services securises.
                En cas d'echec de paiement, l'activation de certains services peut etre suspendue jusqu'a regularisation.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold">4. Regles de conduite</h2>
              <p className="text-muted-foreground">
                Les membres s'engagent a respecter les regles de securite, le materiel, les coachs et les autres
                utilisateurs. Tout comportement inapproprie peut entrainer une suspension temporaire ou definitive.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold">5. Limitation de responsabilite</h2>
              <p className="text-muted-foreground">
                FITZONE met en oeuvre les moyens necessaires pour assurer la disponibilite du service,
                sans garantir une absence totale d'interruption, de bug ou d'indisponibilite temporaire.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold">6. Modification des conditions</h2>
              <p className="text-muted-foreground">
                Ces conditions peuvent etre modifiees a tout moment. La version en vigueur est celle publiee
                sur cette page a la date de consultation.
              </p>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default TermsOfUsePage;
