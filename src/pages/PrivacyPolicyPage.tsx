import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const PrivacyPolicyPage = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-20">
        <div className="container mx-auto px-4 lg:px-8 max-w-4xl">
          <div className="glass-card p-6 md:p-10 space-y-6">
            <h1 className="font-display text-3xl md:text-4xl font-bold">Politique de confidentialite</h1>
            <p className="text-muted-foreground">
              Derniere mise a jour: 12 avril 2026
            </p>

            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold">1. Donnees collectées</h2>
              <p className="text-muted-foreground">
                Dans le cadre des services de la salle, nous pouvons collecter des donnees d'identification
                (nom, prenom, email, telephone), des informations d'abonnement, des donnees de presence et,
                si necessaire, des documents administratifs transmis lors de l'inscription.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold">2. Utilisation des donnees</h2>
              <p className="text-muted-foreground">
                Les donnees sont utilisees pour gerer votre compte membre, traiter les paiements,
                assurer le suivi des seances, communiquer des informations importantes et ameliorer
                la qualite des services proposes par la salle.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold">3. Conservation</h2>
              <p className="text-muted-foreground">
                Les donnees sont conservees pendant la duree strictement necessaire a la gestion de la relation
                membre, puis archivees ou supprimees conformement a nos obligations legales et administratives.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold">4. Partage des donnees</h2>
              <p className="text-muted-foreground">
                Nous ne vendons pas vos donnees. Certaines informations peuvent etre partagees avec des prestataires
                techniques (hebergement, paiement, messagerie) uniquement pour assurer le fonctionnement du service.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold">5. Securite</h2>
              <p className="text-muted-foreground">
                Nous mettons en place des mesures techniques et organisationnelles raisonnables pour proteger
                vos donnees contre la perte, l'acces non autorise, l'alteration ou la divulgation.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold">6. Vos droits</h2>
              <p className="text-muted-foreground">
                Vous pouvez demander l'acces, la correction ou la suppression de vos donnees, dans les limites
                prevues par la loi. Pour toute demande, contactez-nous a: contact@fitzone.com.
              </p>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default PrivacyPolicyPage;
