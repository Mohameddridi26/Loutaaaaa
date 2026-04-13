import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { Camera, FileUp, ChevronRight, Dumbbell, CreditCard, Banknote, CheckCircle, UserPlus } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useState, useRef, useEffect } from "react";
import { validerDetailsPaiement, methodesPaiementConfig } from "@/lib/paiement";
import { useTarifs } from "@/contexts/TarifsContext";
import {
  type PendingInscriptionWorkflowPayload,
  savePendingInscriptionWorkflow,
  clearPendingInscriptionWorkflow,
} from "@/lib/inscriptionPaymentWorkflow";

const methodesPaiement = ["carte_bancaire", "especes"] as const;
const strongPasswordRegex = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const cinRegex = /^(044|099|144|188)\d{5}$/;
const telephoneRegex = /^[9524]\d{7}$/;

const parseAmountTnd = (raw: unknown): number | null => {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  const source = String(raw ?? "").trim();
  if (!source) return null;

  // Keep only digits and decimal separators, then normalize comma to dot.
  const normalized = source.replace(/[^\d.,]/g, "").replace(/,/g, ".");
  const parsed = parseFloat(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const inscriptionSchema = z.object({
  nom: z.string().min(2, "Le nom doit contenir au moins 2 caractères"),
  prenom: z.string().min(2, "Le prénom doit contenir au moins 2 caractères"),
  sexe: z.enum(["homme", "femme"], {
    errorMap: () => ({ message: "Sexe requis" }),
  }),
  email: z.string().email("Email invalide"),
  password: z
    .string()
    .regex(
      strongPasswordRegex,
      "Mot de passe invalide: minimum 8 caractères avec au moins 1 lettre, 1 chiffre et 1 caractère spécial"
    ),
  telephone: z
    .string()
    .regex(telephoneRegex, "Téléphone invalide: 8 chiffres, commence par 9, 5, 2 ou 4"),
  cin: z
    .string()
    .regex(cinRegex, "CIN invalide: 8 chiffres, commence par 099, 188, 144 ou 044"),
  dateOfBirth: z.string().min(1, "Date de naissance requise"),
  photo: z.custom<FileList>((val) => val instanceof FileList && val.length > 0, "Photo requise"),
  profilePhoto: z.custom<FileList>((val) => !val || (val instanceof FileList)).optional(),
  certificatMedical: z.custom<FileList>(
    (val) => val instanceof FileList && val.length > 0,
    "Certificat médical requis"
  ),
  assurance: z.custom<FileList>((val) => !val || (val instanceof FileList)).optional(),
  forfait: z.string().optional(),
  methodePaiement: z.enum(methodesPaiement).optional(),
  numeroCarte: z.string().optional(),
  dateExpiration: z.string().optional(),
  cvv: z.string().optional(),
  titulaire: z.string().optional(),
  iban: z.string().optional(),
  bic: z.string().optional(),
  nomBanque: z.string().optional(),
  montant: z.string().optional(),
  note: z.string().optional(),
  numeroCheque: z.string().optional(),
  banque: z.string().optional(),
  dateEcheance: z.string().optional(),
});

type InscriptionFormValues = z.infer<typeof inscriptionSchema>;

const InscriptionPage = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const forfaitFromUrl = searchParams.get("forfait");
  const { plans } = useTarifs();
  const { register: registerUser } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPaymeeRedirecting, setIsPaymeeRedirecting] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const certificatInputRef = useRef<HTMLInputElement>(null);
  const assuranceInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<InscriptionFormValues>({
    resolver: zodResolver(inscriptionSchema),
    defaultValues: {
      nom: "",
      prenom: "",
      sexe: undefined,
      email: "",
      password: "",
      telephone: "",
      cin: "",
      dateOfBirth: "",
      forfait: "",
      methodePaiement: undefined,
      numeroCarte: "",
      dateExpiration: "",
      cvv: "",
      titulaire: "",
      iban: "",
      bic: "",
      nomBanque: "",
      montant: "",
      note: "",
      numeroCheque: "",
      banque: "",
      dateEcheance: "",
    },
  });

  const methodePaiement = form.watch("methodePaiement");
  const forfaitChoisi = form.watch("forfait");
  const planSelectionne = plans.find((p) => p.name === (forfaitChoisi || forfaitFromUrl));

  useEffect(() => {
    if (forfaitFromUrl && plans.length > 0 && !form.getValues("forfait")) {
      form.setValue("forfait", forfaitFromUrl);
    }
  }, [forfaitFromUrl, plans.length, form]);

  const uploadFilesForPendingWorkflow = async (data: Partial<InscriptionFormValues>) => {
    let profilePhotoPath: string | null = null;
    let photoPath: string | null = null;
    let certificatMedicalPath: string | null = null;
    let assurancePath: string | null = null;

    const uploadFormData = new FormData();

    if (data.profilePhoto?.length) {
      uploadFormData.append("profile_photo", data.profilePhoto[0]);
    }
    if (data.photo?.length) {
      uploadFormData.append("photo", data.photo[0]);
    }
    if (data.certificatMedical?.length) {
      uploadFormData.append("certificat_medical", data.certificatMedical[0]);
    }
    if (data.assurance?.length) {
      uploadFormData.append("assurance", data.assurance[0]);
    }

    if (uploadFormData.has("profile_photo") || uploadFormData.has("photo") || uploadFormData.has("certificat_medical") || uploadFormData.has("assurance")) {
      const uploadRes = await api.post<{ success: boolean; files?: Record<string, string> }>(
        "/api/upload/inscription",
        uploadFormData
      );
      if (!uploadRes.success) {
        throw new Error("Impossible d'uploader les documents avant le paiement.");
      }
      profilePhotoPath = uploadRes.files?.profile_photo ?? null;
      photoPath = uploadRes.files?.photo ?? null;
      certificatMedicalPath = uploadRes.files?.certificat_medical ?? null;
      assurancePath = uploadRes.files?.assurance ?? null;
    }

    return {
      profilePhotoPath,
      photoPath,
      certificatMedicalPath,
      assurancePath,
    };
  };

  const redirectToPaymee = async (data: Partial<InscriptionFormValues>) => {
    const planPourPaiement = plans.find((p) => p.name === (data.forfait || forfaitFromUrl));
    if (!planPourPaiement) {
      toast({
        variant: "destructive",
        title: "Forfait requis",
        description: "Sélectionnez un forfait pour payer par carte.",
      });
      return;
    }

    setIsPaymeeRedirecting(true);
    try {
      const amountTnd = parseAmountTnd(planPourPaiement.price);
      const email = String(data.email || "").trim();
      if (amountTnd == null || !email) {
        if (!email) {
          form.setFocus("email");
        }
        const missing = [
          amountTnd == null ? "amount" : null,
          !email ? "email" : null,
        ].filter(Boolean).join(", ");
        toast({
          variant: "destructive",
          title: "Paiement Paymee",
          description: `Champs obligatoires manquants: ${missing}`,
        });
        return;
      }

      const base = window.location.origin;
      const orderId = `inscription-${Date.now()}`;
      const uploadedFiles = await uploadFilesForPendingWorkflow(data);

      const pendingPayload: PendingInscriptionWorkflowPayload = {
        version: 1,
        createdAt: new Date().toISOString(),
        inscription: {
          nom: String(data.nom || "").trim(),
          prenom: String(data.prenom || "").trim(),
          sexe: String(data.sexe || "").trim(),
          email,
          password: String(data.password || ""),
          telephone: String(data.telephone || "").trim(),
          cin: String(data.cin || "").trim(),
          dateOfBirth: String(data.dateOfBirth || ""),
          typeAbonnementDemande: planPourPaiement.name,
          methodePaiement: "carte_bancaire",
          certificatMedical: !!data.certificatMedical?.length,
          assurance: !!data.assurance?.length,
          photo: !!data.photo?.length,
          profilePhotoPath: uploadedFiles.profilePhotoPath,
          photoPath: uploadedFiles.photoPath,
          certificatMedicalPath: uploadedFiles.certificatMedicalPath,
          assurancePath: uploadedFiles.assurancePath,
        },
        payment: {
          amount: amountTnd,
          orderId,
          paymeeToken: null,
          transactionId: null,
        },
      };
      savePendingInscriptionWorkflow(pendingPayload);

      const paymentBody: Record<string, unknown> = {
        amount: amountTnd,
        plan_type: planPourPaiement.name,
        first_name: data.prenom || "John",
        last_name: data.nom || "Doe",
        email,
        phone: data.telephone || "11111111",
        note: `abonnement salle - ${planPourPaiement.name}`,
        orderId,
        return_url: `${base}/payment-success`,
        cancel_url: `${base}/payment-fail`,
      };
      console.log("create-payment request body:", paymentBody);

      const paymentRes = await api.post<{ success: boolean; payment_url?: string; message?: string; paymee_token?: string; order_id?: string }>(
        "/api/paiements/create-payment",
        paymentBody,
        {
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      if (paymentRes.success && paymentRes.payment_url) {
        savePendingInscriptionWorkflow({
          ...pendingPayload,
          payment: {
            ...pendingPayload.payment,
            paymeeToken: paymentRes.paymee_token ?? null,
            orderId: paymentRes.order_id ?? pendingPayload.payment.orderId,
          },
        });
        window.location.href = paymentRes.payment_url;
        return;
      }

      throw new Error(paymentRes.message || "Impossible de créer le paiement Paymee.");
    } catch (err: unknown) {
      const e = err as { data?: { error?: string; message?: string }; message?: string };
      const msg = e?.data?.error ?? e?.data?.message ?? e?.message ?? "Erreur lors de l'initialisation du paiement Paymee.";
      toast({
        variant: "destructive",
        title: "Paiement Paymee",
        description: msg,
      });
      clearPendingInscriptionWorkflow();
    } finally {
      setIsPaymeeRedirecting(false);
    }
  };

  const onSubmit = async (data: InscriptionFormValues) => {
    const planPourPaiement = plans.find((p) => p.name === (data.forfait || forfaitFromUrl));

    if (!data.methodePaiement) {
      toast({
        variant: "destructive",
        title: "Méthode de paiement requise",
        description: "Veuillez choisir une méthode de paiement.",
      });
      return;
    }
    const paymentDetails: Record<string, string> = {};
    if (data.methodePaiement === "especes") {
      paymentDetails.montant = data.montant ?? "";
      paymentDetails.note = data.note ?? "";
    }

    if (data.methodePaiement === "especes") {
      const paymentResult = validerDetailsPaiement(data.methodePaiement, paymentDetails);
      if (!paymentResult.success) {
        toast({
          variant: "destructive",
          title: "Paiement invalide",
          description: paymentResult.error,
        });
        return;
      }
    }

    if (data.methodePaiement === "carte_bancaire") {
      await redirectToPaymee(data);
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Vérifier l'âge côté client
      const birthDate = new Date(data.dateOfBirth);
      const today = new Date();
      let age = today.getFullYear() - birthDate.getFullYear();
      const monthDiff = today.getMonth() - birthDate.getMonth();
      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
        age--;
      }
      if (age < 18) {
        toast({
          variant: "destructive",
          title: "Accès refusé",
          description: "Vous devez avoir au moins 18 ans pour vous inscrire.",
        });
        return;
      }

      // 2. Uploader la photo de profil si fournie
      let profilePhotPath: string | undefined = undefined;
      if (data.profilePhoto?.length) {
        const formData = new FormData();
        formData.append("profile_photo", data.profilePhoto[0]);
        try {
          const uploadRes = await api.post<{ success: boolean; files?: Record<string, string> }>(
            "/api/upload/inscription",
            formData
          );
          if (uploadRes.success && uploadRes.files?.profile_photo) {
            profilePhotPath = uploadRes.files.profile_photo;
          }
        } catch (err) {
          console.error("Erreur upload photo profil:", err);
          // Continuer sans photo de profil
        }
      }

      // 3. Créer le compte membre (email + mot de passe) en base
      const user = await registerUser({
        nom: data.nom,
        prenom: data.prenom,
        sexe: data.sexe,
        email: data.email,
        password: data.password,
        telephone: data.telephone,
        cin: data.cin,
        dateOfBirth: data.dateOfBirth,
        profilePhotoPath: profilePhotPath,
      });
      if (!user) {
        toast({
          variant: "destructive",
          title: "Erreur",
          description: "Cet email est déjà utilisé ou une erreur est survenue.",
        });
        return;
      }

      // 4. Upload des documents (photo, certificat, assurance)
      const formData = new FormData();
      if (data.photo?.length) formData.append("photo", data.photo[0]);
      if (data.certificatMedical?.length) formData.append("certificat_medical", data.certificatMedical[0]);
      if (data.assurance?.length) formData.append("assurance", data.assurance[0]);
      let photo_path: string | null = null;
      let certificat_medical_path: string | null = null;
      let assurance_path: string | null = null;
      if (formData.has("photo") || formData.has("certificat_medical") || formData.has("assurance")) {
        const uploadRes = await api.post<{ success: boolean; files?: Record<string, string> }>("/api/upload/inscription", formData);
        if (uploadRes.success && uploadRes.files) {
          photo_path = uploadRes.files.photo ?? null;
          certificat_medical_path = uploadRes.files.certificat_medical ?? null;
          assurance_path = uploadRes.files.assurance ?? null;
        }
      }

      // 5. Créer l'inscription (dossier) liée au membre avec les chemins des documents
      await api.post("/api/inscriptions", {
        user_id: user.id,
        nom: data.nom,
        prenom: data.prenom,
        email: data.email,
        telephone: data.telephone,
        cin: data.cin,
        certificat_medical: !!data.certificatMedical?.length,
        assurance: !!data.assurance?.length,
        photo: !!data.photo?.length,
        photo_path: photo_path ?? undefined,
        certificat_medical_path: certificat_medical_path ?? undefined,
        assurance_path: assurance_path ?? undefined,
        type_abonnement_demande: planPourPaiement?.name ?? planSelectionne?.name ?? null,
        methode_paiement: data.methodePaiement,
      });

      toast({
        title: "Inscription envoyée",
        description: "Votre dossier a été enregistré. Un administrateur validera votre demande. Vous recevrez l'accès à l'espace membre après acceptation.",
      });
      navigate("/login", { replace: true });
    } catch (err: unknown) {
      const msg = err && typeof err === "object" && "message" in err ? String((err as { message: string }).message) : "Une erreur est survenue. Veuillez réessayer.";
      toast({
        variant: "destructive",
        title: "Erreur",
        description: msg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background page-shell">
      <Navbar />
      <main className="pt-24 pb-20">
        <div className="container mx-auto px-4 lg:px-8">
          {/* Header */}
          <div className="text-center mb-12 space-y-4">
            <p className="section-kicker">
              Pipeline d'inscription numérique
            </p>
            <h1 className="section-title md:text-5xl">
              S'inscrire à <span className="text-gradient-gold">FITZONE</span>
            </h1>
            <p className="section-subtitle max-w-2xl mx-auto">
              Complétez votre dossier d'inscription. Un administrateur validera votre dossier.
              Si des pièces manquent, le statut restera « En attente de pièces ».
            </p>
          </div>

          {/* Affichage du forfait sélectionné */}
          {planSelectionne && (
            <div className="max-w-2xl mx-auto mb-6">
              <div className="surface-panel p-4 border-2 border-primary/30 bg-primary/5 animate-fade-in-up">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <CheckCircle className="w-5 h-5 text-primary" />
                    <div>
                      <p className="text-sm text-muted-foreground">Forfait sélectionné</p>
                      <p className="font-display text-lg font-bold">
                        {planSelectionne.name} - {planSelectionne.price} DT {planSelectionne.period}
                      </p>
                    </div>
                  </div>
                  <Badge variant="secondary" className="text-sm">
                    {planSelectionne.description}
                  </Badge>
                </div>
              </div>
            </div>
          )}

          {/* Form Card */}
          <div className="glass-card p-6 md:p-10 max-w-2xl mx-auto animate-fade-in-up" style={{ animationDelay: "110ms" }}>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
                {/* Données personnelles */}
                <div className="form-section">
                  <h2 className="font-display text-xl font-bold flex items-center gap-2">
                    <Dumbbell className="w-5 h-5 text-primary" />
                    Données personnelles
                  </h2>

                  <div className="grid md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="nom"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nom</FormLabel>
                          <FormControl>
                            <Input placeholder="Votre nom" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="sexe"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Sexe</FormLabel>
                          <Select value={field.value} onValueChange={field.onChange}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Sélectionnez votre sexe" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="homme">Homme</SelectItem>
                              <SelectItem value="femme">Femme</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="prenom"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Prénom</FormLabel>
                          <FormControl>
                            <Input placeholder="Votre prénom" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="email@exemple.com" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="rounded-lg border border-primary/35 bg-primary/5 p-4 space-y-2">
                    <h3 className="font-medium flex items-center gap-2 text-primary">
                      <UserPlus className="w-4 h-4" />
                      Créer votre compte membre
                    </h3>
                    <FormDescription>
                      Choisissez un mot de passe pour vous connecter à votre espace membre après l'inscription.
                    </FormDescription>
                    <FormField
                      control={form.control}
                      name="password"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Mot de passe *</FormLabel>
                          <FormControl>
                            <Input type="password" placeholder="Ex: Fitzone@2026" {...field} />
                          </FormControl>
                          <FormDescription>
                            Minimum 8 caractères avec au moins une lettre, un chiffre et un caractère spécial.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="telephone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Téléphone</FormLabel>
                        <FormControl>
                          <Input type="tel" placeholder="06 12 34 56 78" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="cin"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>CIN (Carte d'identité nationale)</FormLabel>
                        <FormControl>
                            <Input placeholder="09912345" maxLength={8} {...field} />
                        </FormControl>
                          <FormDescription>
                            Format obligatoire: 8 chiffres, préfixe 099, 188, 144 ou 044.
                          </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="dateOfBirth"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Date de naissance (18+ obligatoire)</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {/* Photo */}
                  <FormField
                    control={form.control}
                    name="photo"
                    render={({ field: { onChange, value } }) => (
                      <FormItem>
                        <FormLabel>Photo d'identité</FormLabel>
                        <div className="space-y-2">
                          <input
                            ref={photoInputRef}
                            id="photo-upload"
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const files = e.target.files;
                              if (files && files.length > 0) onChange(files);
                            }}
                          />
                          <label
                            htmlFor="photo-upload"
                            className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-border rounded-lg cursor-pointer hover:border-primary/50 hover:bg-secondary/30 transition-colors"
                          >
                            <Camera className="w-10 h-10 text-muted-foreground mb-2" />
                            <span className="text-sm text-muted-foreground">
                              {value?.length ? value[0].name : "Cliquez pour sélectionner une photo"}
                            </span>
                          </label>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="profilePhoto"
                    render={({ field: { onChange, value } }) => (
                      <FormItem>
                        <FormLabel>Photo de profil (optionnel)</FormLabel>
                        <FormDescription>
                          Téléchargez une photo de profil pour votre compte
                        </FormDescription>
                        <div className="space-y-2">
                          <input
                            id="profile-photo-upload"
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const files = e.target.files;
                              if (files && files.length > 0) onChange(files);
                            }}
                          />
                          <label
                            htmlFor="profile-photo-upload"
                            className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-border rounded-lg cursor-pointer hover:border-primary/50 hover:bg-secondary/30 transition-colors"
                          >
                            <Camera className="w-10 h-10 text-muted-foreground mb-2" />
                            <span className="text-sm text-muted-foreground">
                              {value?.length ? value[0].name : "Cliquez pour sélectionner une photo de profil (optionnel)"}
                            </span>
                          </label>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {/* Documents */}
                <div className="form-section border-t-0">
                  <h2 className="font-display text-xl font-bold flex items-center gap-2">
                    <FileUp className="w-5 h-5 text-primary" />
                    Documents
                  </h2>

                  <FormField
                    control={form.control}
                    name="certificatMedical"
                    render={({ field: { onChange, value } }) => (
                      <FormItem>
                        <FormLabel>Certificat médical *</FormLabel>
                        <FormDescription>
                          Certificat d'aptitude à la pratique du sport (obligatoire)
                        </FormDescription>
                        <div className="space-y-2">
                          <input
                            ref={certificatInputRef}
                            id="certificat-upload"
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png,image/jpeg,image/png,application/pdf"
                            className="sr-only"
                            onChange={(e) => {
                              const files = e.target.files;
                              if (files && files.length > 0) onChange(files);
                            }}
                          />
                          <label
                            htmlFor="certificat-upload"
                            className="flex flex-col items-center justify-center w-full h-24 border-2 border-dashed border-border rounded-lg cursor-pointer hover:border-primary/50 hover:bg-secondary/30 transition-colors"
                          >
                            <FileUp className="w-8 h-8 text-muted-foreground mb-1" />
                            <span className="text-sm text-muted-foreground">
                              {value?.length ? value[0].name : "Cliquez pour sélectionner (PDF, JPG ou PNG)"}
                            </span>
                          </label>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="assurance"
                    render={({ field: { onChange, value } }) => (
                      <FormItem>
                        <FormLabel>Assurance (optionnel)</FormLabel>
                        <div className="space-y-2">
                          <input
                            ref={assuranceInputRef}
                            id="assurance-upload"
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png,image/jpeg,image/png,application/pdf"
                            className="sr-only"
                            onChange={(e) => {
                              const files = e.target.files;
                              if (files && files.length > 0) onChange(files);
                            }}
                          />
                          <label
                            htmlFor="assurance-upload"
                            className="flex flex-col items-center justify-center w-full h-24 border-2 border-dashed border-border rounded-lg cursor-pointer hover:border-primary/50 hover:bg-secondary/30 transition-colors"
                          >
                            <FileUp className="w-8 h-8 text-muted-foreground mb-1" />
                            <span className="text-sm text-muted-foreground">
                              {value?.length ? value[0].name : "Cliquez pour sélectionner (PDF, JPG ou PNG - optionnel)"}
                            </span>
                          </label>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {/* Méthode de paiement */}
                <div className="form-section border-t-0">
                  <h2 className="font-display text-xl font-bold flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-primary" />
                    Méthode de paiement
                  </h2>
                  <FormDescription>
                    Choisissez comment vous souhaitez régler votre inscription. Les champs affichés dépendent de la méthode.
                  </FormDescription>

                  <FormField
                    control={form.control}
                    name="forfait"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Forfait d'abonnement *</FormLabel>
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Choisir un forfait" />
                          </SelectTrigger>
                          <SelectContent>
                            {plans.map((plan) => (
                              <SelectItem key={plan.id ?? plan.name} value={plan.name}>
                                <span className="font-medium">{plan.name}</span>
                                <span className="text-muted-foreground ml-2">
                                  — {plan.price} DT {plan.period}
                                </span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormDescription>
                          Obligatoire si vous choisissez un forfait, puis le paiement par carte se fera sur Paymee.
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="methodePaiement"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Méthode de paiement *</FormLabel>
                        <Select
                          value={field.value ?? ""}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Choisir une méthode" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="carte_bancaire">
                              <span className="flex items-center gap-2">
                                <CreditCard className="w-4 h-4" /> Carte bancaire (Paymee)
                              </span>
                            </SelectItem>
                            <SelectItem value="especes">
                              <span className="flex items-center gap-2">
                                <Banknote className="w-4 h-4" /> Espèces (liquide)
                              </span>
                            </SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {methodePaiement && (
                    <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-4">
                      <p className="text-sm font-medium text-muted-foreground">
                        {methodesPaiementConfig[methodePaiement].description}
                      </p>
                      <ul className="text-xs text-muted-foreground list-disc list-inside space-y-0.5">
                        {methodesPaiementConfig[methodePaiement].contraintes.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>

                      {methodePaiement === "carte_bancaire" && (
                        <div className="space-y-3">
                          <div className="rounded-md border border-primary/20 bg-primary/5 p-4 text-sm text-muted-foreground">
                            Vous serez redirigé vers Paymee pour finaliser le paiement par carte bancaire.
                            Aucun numéro de carte n'est saisi sur ce formulaire.
                          </div>
                          <Button
                            type="button"
                            className="w-full"
                            onClick={async () => {
                              const formOk = await form.trigger(
                                [
                                  "nom",
                                  "prenom",
                                  "sexe",
                                  "email",
                                  "password",
                                  "telephone",
                                  "cin",
                                  "dateOfBirth",
                                  "forfait",
                                  "methodePaiement",
                                  "photo",
                                  "certificatMedical",
                                ],
                                { shouldFocus: true }
                              );
                              if (!formOk) {
                                toast({
                                  variant: "destructive",
                                  title: "Formulaire incomplet",
                                  description: "Veuillez compléter les champs requis avant de continuer vers Paymee.",
                                });
                                return;
                              }
                              void redirectToPaymee(form.getValues());
                            }}
                            disabled={isPaymeeRedirecting}
                          >
                            {isPaymeeRedirecting ? "Redirection vers Paymee..." : "Continuer vers Paymee"}
                          </Button>
                        </div>
                      )}

                      {methodePaiement === "especes" && (
                        <div className="grid gap-4 pt-2">
                          <FormField
                            control={form.control}
                            name="montant"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Montant prévu (optionnel)</FormLabel>
                                <FormControl>
                                  <Input placeholder="Montant en DH" {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name="note"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Note (optionnel)</FormLabel>
                                <FormControl>
                                  <Input placeholder="Paiement à l'accueil" {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Submit */}
                <div className="flex flex-col sm:flex-row gap-4 pt-4">
                  <Button
                    type="submit"
                    className="btn-primary-glow flex-1"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      "Envoi en cours..."
                    ) : (
                      <>
                        Soumettre mon dossier
                        <ChevronRight className="w-4 h-4 ml-2" />
                      </>
                    )}
                  </Button>
                  <Button variant="outline" asChild>
                    <Link to="/">Annuler</Link>
                  </Button>
                </div>
              </form>
            </Form>
          </div>

          <p className="text-center text-sm text-muted-foreground mt-6">
            Vous avez déjà un compte ?{" "}
            <Link to="/login" className="text-primary hover:underline">
              Se connecter
            </Link>
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default InscriptionPage;
