export const PENDING_INSCRIPTION_STORAGE_KEY = "fitzone_pending_inscription_after_payment";

export interface PendingInscriptionWorkflowPayload {
  version: number;
  createdAt: string;
  inscription: {
    nom: string;
    prenom: string;
    sexe: string;
    email: string;
    password: string;
    telephone: string;
    cin: string;
    dateOfBirth: string;
    typeAbonnementDemande: string | null;
    methodePaiement: "carte_bancaire";
    certificatMedical: boolean;
    assurance: boolean;
    photo: boolean;
    profilePhotoPath: string | null;
    photoPath: string | null;
    certificatMedicalPath: string | null;
    assurancePath: string | null;
  };
  payment: {
    amount: number;
    orderId: string;
    paymeeToken: string | null;
    transactionId: string | null;
  };
}

export function savePendingInscriptionWorkflow(payload: PendingInscriptionWorkflowPayload): void {
  localStorage.setItem(PENDING_INSCRIPTION_STORAGE_KEY, JSON.stringify(payload));
}

export function getPendingInscriptionWorkflow(): PendingInscriptionWorkflowPayload | null {
  const raw = localStorage.getItem(PENDING_INSCRIPTION_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PendingInscriptionWorkflowPayload;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingInscriptionWorkflow(): void {
  localStorage.removeItem(PENDING_INSCRIPTION_STORAGE_KEY);
}
