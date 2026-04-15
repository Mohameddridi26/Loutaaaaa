import { useMemo } from "react";
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
  type ChartOptions,
} from "chart.js";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ArrowUpRight,
  Calendar,
  DollarSign,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { useTheme } from "@/contexts/ThemeContext";
import type { Abonnement } from "@/lib/abonnements";
import type { Inscription } from "@/lib/inscriptions";
import type { Report } from "@/lib/reports";
import type { Reservation } from "@/lib/reservations";
import type { Seance } from "@/lib/seances";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler
);

interface AdminIdentity {
  nom: string;
  prenom: string;
  email: string;
  role: string;
}

interface DashboardKpis {
  demandesInscription: number;
  dossiersAValider: number;
  dossiersPiecesManquantes: number;
  abonnementsARenouveler: number;
}

interface AdminDashboardProps {
  admin: AdminIdentity;
  abonnements: Abonnement[];
  inscriptions: Inscription[];
  reservations: Reservation[];
  reports: Report[];
  seances: Seance[];
  kpis: DashboardKpis;
}

const PRICE_BY_PLAN: Record<string, number> = {
  mensuel: 160,
  trimestriel: 420,
  annuel: 1460,
};

const MONTH_LABELS = [
  "Jan",
  "Fev",
  "Mar",
  "Avr",
  "Mai",
  "Juin",
  "Juil",
  "Aout",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function toDt(value: number) {
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(value)} DT`;
}

function percent(value: number, total: number) {
  if (!total) return 0;
  return Math.round((value / total) * 100);
}

function getInscriptionDate(ins: Inscription) {
  const d = new Date(ins.dateSoumission);
  return Number.isNaN(d.getTime()) ? null : d;
}

function getReservationDate(res: Reservation) {
  const d = new Date(res.dateSeance || res.dateReservation);
  return Number.isNaN(d.getTime()) ? null : d;
}

function getAbonnementDate(value?: string | Date | null) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function planOf(ins: Inscription) {
  const raw = (ins.typeAbonnementDemande || "mensuel").toLowerCase();
  if (raw.includes("ann")) return "annuel";
  if (raw.includes("tri")) return "trimestriel";
  return "mensuel";
}

function statusLabel(statut: Inscription["statut"]) {
  if (statut === "valide") return { label: "Actif", cls: "bg-emerald-500/20 text-emerald-300" };
  if (statut === "en_attente_validation" || statut === "en_attente_pieces") {
    return { label: "En attente", cls: "bg-amber-500/20 text-amber-300" };
  }
  return { label: "Rejete", cls: "bg-red-500/20 text-red-300" };
}

export default function AdminDashboard({
  abonnements,
  inscriptions,
  reservations,
  reports,
  seances,
  kpis,
}: AdminDashboardProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const activeMembers = useMemo(
    () => inscriptions.filter((i) => i.statut === "valide").length,
    [inscriptions]
  );

  const totalRevenueAllSubscribers = useMemo(() => {
    return abonnements.reduce((acc, abonnement) => {
      return acc + Number(abonnement.prix || 0);
    }, 0);
  }, [abonnements]);

  const retentionRate = useMemo(() => {
    const total = inscriptions.length;
    if (!total) return 0;
    return Math.round((activeMembers / total) * 100);
  }, [activeMembers, inscriptions]);

  const abonnementBreakdown = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    let nouveaux = 0;
    let expires = 0;
    let aRenouveler = 0;
    let paiementsEspeces = 0;

    for (const abonnement of abonnements) {
      if (abonnement.methodePaiement === "especes") {
        paiementsEspeces += 1;
      }

      if (abonnement.statut === "expire") {
        expires += 1;
        continue;
      }

      if (abonnement.statut === "a_renouveler") {
        aRenouveler += 1;
        continue;
      }

      const dateDebut = getAbonnementDate(abonnement.dateDebut);
      if (!dateDebut) {
        nouveaux += 1;
        continue;
      }

      dateDebut.setHours(0, 0, 0, 0);
      const diffDays = Math.ceil((now.getTime() - dateDebut.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays <= 30) {
        nouveaux += 1;
      }
    }

    return {
      total: abonnements.length,
      nouveaux,
      expires,
      aRenouveler,
      paiementsEspeces,
    };
  }, [abonnements]);

  const genderTotals = useMemo(() => {
    const byMember = new Map<string, "homme" | "femme" | null>();

    for (const abonnement of abonnements) {
      const memberId = abonnement.membreId || abonnement.id;
      const sexe = abonnement.membreSexe ?? null;
      if (!byMember.has(memberId)) byMember.set(memberId, sexe);
    }

    let hommes = 0;
    let femmes = 0;
    for (const sexe of byMember.values()) {
      if (sexe === "homme") hommes += 1;
      if (sexe === "femme") femmes += 1;
    }

    return {
      hommes,
      femmes,
      totalKnown: hommes + femmes,
    };
  }, [abonnements]);

  const abonnementHealth = useMemo(() => {
    const total = abonnements.length;
    if (!total) {
      return {
        total,
        actifs: 0,
        expires: 0,
        aRenouveler: 0,
        pctActifs: 0,
        pctExpires: 0,
        pctRenouveler: 0,
      };
    }

    const now = new Date();
    now.setHours(0, 0, 0, 0);

    let actifs = 0;
    let expires = 0;
    let aRenouveler = 0;

    for (const abonnement of abonnements) {
      const end = new Date(abonnement.dateFin);
      if (Number.isNaN(end.getTime())) continue;
      end.setHours(0, 0, 0, 0);

      const diffDays = Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      if (diffDays < 0 || abonnement.statut === "expire") {
        expires += 1;
      } else if (diffDays <= 3 || abonnement.statut === "a_renouveler") {
        // Business rule: <= 3 days remaining means "a renouveler".
        aRenouveler += 1;
      } else {
        actifs += 1;
      }
    }

    return {
      total,
      actifs,
      expires,
      aRenouveler,
      pctActifs: Math.round((actifs / total) * 100),
      pctExpires: Math.round((expires / total) * 100),
      pctRenouveler: Math.round((aRenouveler / total) * 100),
    };
  }, [abonnements]);

  const planDistribution = useMemo(() => {
    const counts = { mensuel: 0, trimestriel: 0, annuel: 0 };
    for (const ins of inscriptions) counts[planOf(ins)] += 1;
    const total = counts.mensuel + counts.trimestriel + counts.annuel;

    return {
      counts,
      total,
      pct: {
        mensuel: percent(counts.mensuel, total),
        trimestriel: percent(counts.trimestriel, total),
        annuel: percent(counts.annuel, total),
      },
    };
  }, [inscriptions]);

  const latestInscriptions = useMemo(() => {
    return [...inscriptions]
      .sort((a, b) => {
        const da = getInscriptionDate(a)?.getTime() || 0;
        const db = getInscriptionDate(b)?.getTime() || 0;
        return db - da;
      })
      .slice(0, 4);
  }, [inscriptions]);

  const pendingAlerts = useMemo(
    () => reports.filter((r) => r.statut === "en_attente").length,
    [reports]
  );

  const caByMonth = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const prevYear = currentYear - 1;
    const current = Array.from({ length: 12 }, () => 0);
    const prev = Array.from({ length: 12 }, () => 0);

    for (const ins of inscriptions) {
      if (ins.statut !== "valide") continue;
      const d = getInscriptionDate(ins);
      if (!d) continue;
      const m = d.getMonth();
      const v = PRICE_BY_PLAN[planOf(ins)];

      if (d.getFullYear() === currentYear) current[m] += v;
      if (d.getFullYear() === prevYear) prev[m] += v;
    }

    return { current, prev };
  }, [inscriptions]);

  const growthRate = useMemo(() => {
    const totalCurrent = caByMonth.current.reduce((a, b) => a + b, 0);
    const totalPrev = caByMonth.prev.reduce((a, b) => a + b, 0);
    if (!totalPrev) return totalCurrent > 0 ? 100 : 0;
    return Number((((totalCurrent - totalPrev) / totalPrev) * 100).toFixed(1));
  }, [caByMonth]);

  const activityByMonth = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const inscriptionsByMonth = Array.from({ length: 12 }, () => 0);
    const reservationsByMonth = Array.from({ length: 12 }, () => 0);

    for (const ins of inscriptions) {
      const d = getInscriptionDate(ins);
      if (!d || d.getFullYear() !== year) continue;
      inscriptionsByMonth[d.getMonth()] += 1;
    }

    for (const res of reservations) {
      const d = getReservationDate(res);
      if (!d || d.getFullYear() !== year) continue;
      reservationsByMonth[d.getMonth()] += 1;
    }

    return { inscriptionsByMonth, reservationsByMonth };
  }, [inscriptions, reservations]);

  const reservations30Days = useMemo(() => {
    const now = new Date();
    const days = Array.from({ length: 30 }, (_, idx) => {
      const d = new Date(now);
      d.setDate(now.getDate() - (29 - idx));
      d.setHours(0, 0, 0, 0);
      return d;
    });

    const labels = days.map((d) => d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }));
    const values = days.map((day) => {
      const key = day.toISOString().slice(0, 10);
      return reservations.reduce((acc, res) => {
        const d = getReservationDate(res);
        if (!d) return acc;
        return d.toISOString().slice(0, 10) === key ? acc + 1 : acc;
      }, 0);
    });

    return { labels, values };
  }, [reservations]);

  const attendanceHeatmap = useMemo(() => {
    const dayLabels = [
      "Lundi",
      "Mardi",
      "Mercredi",
      "Jeudi",
      "Vendredi",
      "Samedi",
      "Dimanche",
    ];
    const slotLabels = ["06-10", "10-14", "14-18", "18-22"];
    const matrix = dayLabels.map(() => slotLabels.map(() => 0));

    for (const reservation of reservations) {
      const date = getReservationDate(reservation);
      if (!date) continue;

      const dayIndex = (date.getDay() + 6) % 7; // Monday = 0
      const hour = Number.parseInt((reservation.heureDebut || "09:00").slice(0, 2), 10);
      if (!Number.isFinite(hour)) continue;

      let slotIndex = 0;
      if (hour >= 10 && hour < 14) slotIndex = 1;
      else if (hour >= 14 && hour < 18) slotIndex = 2;
      else if (hour >= 18) slotIndex = 3;

      matrix[dayIndex][slotIndex] += 1;
    }

    const maxValue = Math.max(1, ...matrix.flat());
    return { dayLabels, slotLabels, matrix, maxValue };
  }, [reservations]);

  const popularActivities = useMemo(() => {
    const counts = new Map<string, number>([
      ["Yoga", 0],
      ["Musculation", 0],
      ["Crossfit", 0],
    ]);

    const normalize = (name?: string | null) => {
      const raw = (name || "").toLowerCase().trim();
      if (!raw) return "Autre";
      if (raw.includes("cross")) return "Crossfit";
      if (raw.includes("musc")) return "Musculation";
      if (raw.includes("yoga")) return "Yoga";
      return raw.charAt(0).toUpperCase() + raw.slice(1);
    };

    for (const reservation of reservations) {
      const key = normalize(reservation.activite);
      counts.set(key, (counts.get(key) || 0) + 1);
    }

    for (const seance of seances) {
      const key = normalize(seance.activite);
      counts.set(key, (counts.get(key) || 0) + 1);
    }

    const items = [...counts.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);

    const maxValue = Math.max(1, ...items.map((item) => item.value));
    return { items, maxValue };
  }, [reservations, seances]);

  const chartText = isDark ? "rgba(229,231,235,0.9)" : "rgba(24,24,27,0.9)";
  const chartGrid = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";

  const sharedLineOptions: ChartOptions<"line"> = {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: 900,
      easing: "easeOutQuart",
    },
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: {
        labels: { color: chartText },
      },
      tooltip: {
        backgroundColor: isDark ? "rgba(10,10,10,0.95)" : "rgba(255,255,255,0.95)",
        titleColor: chartText,
        bodyColor: chartText,
      },
    },
    scales: {
      x: {
        grid: { color: chartGrid },
        ticks: { color: chartText, maxRotation: 0, autoSkip: true },
      },
      y: {
        beginAtZero: true,
        grid: { color: chartGrid },
        ticks: { color: chartText },
      },
    },
  };

  const caLineData = {
    labels: MONTH_LABELS,
    datasets: [
      {
        label: "CA annee en cours",
        data: caByMonth.current,
        borderColor: "rgba(234,179,8,1)",
        backgroundColor: "rgba(234,179,8,0.18)",
        pointBackgroundColor: "rgba(234,179,8,1)",
        pointRadius: 3,
        tension: 0.32,
        fill: true,
      },
      {
        label: "CA annee precedente",
        data: caByMonth.prev,
        borderColor: "rgba(120,113,108,0.85)",
        backgroundColor: "rgba(120,113,108,0.08)",
        pointRadius: 2,
        tension: 0.32,
        fill: true,
      },
    ],
  };

  const activityLineData = {
    labels: MONTH_LABELS,
    datasets: [
      {
        label: "Nouveaux abonnements",
        data: activityByMonth.inscriptionsByMonth,
        borderColor: "rgba(234,179,8,1)",
        backgroundColor: "rgba(234,179,8,0.15)",
        pointRadius: 2,
        tension: 0.28,
        fill: true,
      },
      {
        label: "Reservations",
        data: activityByMonth.reservationsByMonth,
        borderColor: "rgba(34,197,94,1)",
        backgroundColor: "rgba(34,197,94,0.12)",
        pointRadius: 2,
        tension: 0.28,
        fill: true,
      },
    ],
  };

  const reservationsLineData = {
    labels: reservations30Days.labels,
    datasets: [
      {
        label: "Reservations quotidiennes",
        data: reservations30Days.values,
        borderColor: "rgba(234,179,8,1)",
        backgroundColor: "rgba(234,179,8,0.12)",
        pointRadius: 2,
        tension: 0.25,
        fill: true,
      },
    ],
  };

  const plansDoughnutData = {
    labels: ["Mensuel", "Trimestriel", "Annuel"],
    datasets: [
      {
        data: [
          planDistribution.counts.mensuel,
          planDistribution.counts.trimestriel,
          planDistribution.counts.annuel,
        ],
        backgroundColor: [
          "rgba(234,179,8,0.95)",
          "rgba(161,98,7,0.95)",
          "rgba(87,83,78,0.95)",
        ],
        borderColor: isDark ? "rgba(10,10,10,0.95)" : "rgba(255,255,255,0.95)",
        borderWidth: 2,
        hoverOffset: 10,
      },
    ],
  };

  const doughnutOptions: ChartOptions<"doughnut"> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "62%",
    animation: {
      animateScale: true,
      duration: 900,
    },
    plugins: {
      legend: {
        labels: { color: chartText },
      },
      tooltip: {
        callbacks: {
          label: (ctx) => {
            const value = Number(ctx.raw || 0);
            const p = percent(value, planDistribution.total);
            return `${ctx.label}: ${value} (${p}%)`;
          },
        },
      },
    },
  };

  const genderBarData = {
    labels: ["Hommes", "Femmes"],
    datasets: [
      {
        label: "Membres",
        data: [genderTotals.hommes, genderTotals.femmes],
        backgroundColor: ["rgba(115,115,115,0.9)", "rgba(234,179,8,0.9)"],
        borderColor: ["rgba(82,82,82,1)", "rgba(234,179,8,1)"],
        borderWidth: 1,
        borderRadius: 8,
      },
    ],
  };

  const genderBarOptions: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: { color: chartText },
      },
      tooltip: {
        backgroundColor: isDark ? "rgba(10,10,10,0.95)" : "rgba(255,255,255,0.95)",
        titleColor: chartText,
        bodyColor: chartText,
      },
    },
    scales: {
      x: {
        grid: { color: chartGrid },
        ticks: { color: chartText },
      },
      y: {
        beginAtZero: true,
        grid: { color: chartGrid },
        ticks: { color: chartText, precision: 0 },
      },
    },
  };

  const heroClass =
    "rounded-3xl border border-border/70 bg-gradient-to-br from-primary/15 via-card/95 to-background p-8 text-foreground shadow-lg shadow-black/5 dark:shadow-black/30";

  const panelClass =
    "dashboard-element-animated rounded-2xl border border-border/70 bg-card/90 p-5 shadow-lg shadow-black/5 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_14px_36px_hsl(var(--primary)/0.18)] dark:shadow-black/35";

  const metricRowClass =
    "rounded-lg border border-border/60 bg-secondary/35 px-3 py-2 text-foreground transition-colors duration-200 hover:border-primary/35 hover:bg-secondary/55";

  const listItemClass =
    "flex items-center justify-between rounded-xl border border-border/70 bg-secondary/35 px-4 py-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/35 hover:bg-secondary/55";

  const chartCardClass = `chart-curve-animated ${panelClass}`;

  const getHeatCellColor = (value: number) => {
    const ratio = value / attendanceHeatmap.maxValue;
    if (ratio === 0) return "bg-secondary/45";
    if (ratio < 0.34) return "bg-sky-500/35";
    if (ratio < 0.67) return "bg-primary/45";
    return "bg-rose-500/45";
  };

  return (
    <div className="space-y-6">
      <section className={heroClass}>
        <p className="text-xs uppercase tracking-[0.35em] text-primary/90">Statistiques & Reporting</p>
        <h1 className="mt-2 text-4xl font-bold leading-tight md:text-5xl">
          Vision complete de la salle
        </h1>
        <p className="mt-3 text-base text-muted-foreground">
          Pilotage des operations, inscriptions, seances et qualite de service.
        </p>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className={panelClass}>
          <CardContent className="p-0">
            <div className="mb-5 flex items-center justify-between">
              <div className="rounded-xl bg-primary/15 p-3 text-primary transition-colors duration-200 group-hover:bg-primary/20">
                <DollarSign className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-muted-foreground">{abonnementBreakdown.total} abonnes</p>
            </div>
            <p className="text-4xl font-bold text-foreground">{toDt(totalRevenueAllSubscribers)}</p>
            <p className="mt-1 text-lg text-foreground/90">Chiffre d'affaires</p>
            <p className="text-sm text-muted-foreground">Total de tous les abonnes</p>
          </CardContent>
        </Card>

        <Card className={panelClass}>
          <CardContent className="p-0">
            <div className="mb-5 flex items-center justify-between">
              <div className="rounded-xl bg-primary/15 p-3 text-primary">
                <UserRound className="h-5 w-5" />
              </div>
            </div>
            <p className="text-4xl font-bold text-foreground">{abonnementBreakdown.total}</p>
            <p className="mt-1 text-lg text-foreground/90">Membres abonnes</p>
          </CardContent>
        </Card>

        <Card className={panelClass}>
          <CardContent className="p-0">
            <div className="mb-5 flex items-center justify-between">
              <div className="rounded-xl bg-primary/15 p-3 text-primary">
                <Calendar className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-muted-foreground">Suivi abonnements</p>
            </div>
            <p className="text-4xl font-bold text-foreground">{abonnementHealth.pctActifs}%</p>
            <p className="mt-1 text-lg text-foreground/90">Abonnements actifs</p>
            <div className="mt-3 space-y-3 text-sm text-muted-foreground">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span>Actifs</span>
                  <span>{abonnementHealth.pctActifs}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-secondary/80">
                  <div
                    className="h-2 rounded-full bg-primary transition-all duration-500"
                    style={{ width: `${Math.max(0, abonnementHealth.pctActifs)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span>A renouveler</span>
                  <span>{abonnementHealth.pctRenouveler}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-secondary/80">
                  <div
                    className="h-2 rounded-full bg-amber-500 transition-all duration-500"
                    style={{ width: `${Math.max(0, abonnementHealth.pctRenouveler)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span>Expires</span>
                  <span>{abonnementHealth.pctExpires}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-secondary/80">
                  <div
                    className="h-2 rounded-full bg-red-500 transition-all duration-500"
                    style={{ width: `${Math.max(0, abonnementHealth.pctExpires)}%` }}
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={panelClass}>
          <CardContent className="p-0">
            <div className="mb-5 flex items-center justify-between">
              <div className="rounded-xl bg-primary/15 p-3 text-primary">
                <ArrowUpRight className="h-5 w-5" />
              </div>
              <p className="flex items-center gap-1 text-sm font-semibold text-emerald-400">
                <ArrowUpRight className="h-4 w-4" /> Especes {abonnementBreakdown.paiementsEspeces}/{abonnementBreakdown.total}
              </p>
            </div>
            <p className="text-4xl font-bold text-foreground">{retentionRate}%</p>
            <p className="mt-1 text-lg text-foreground/90">Taux de Retention</p>
            <p className="text-sm text-muted-foreground">Paiement espece sur les abonnements</p>
          </CardContent>
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card className={panelClass}>
          <CardHeader className="p-0 pb-5">
            <CardTitle className="text-3xl font-bold text-foreground">Heatmap presence & activites populaires</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 p-0">
            <div className="rounded-xl border border-border/60 bg-secondary/30 p-4">
              <div className="mb-3 flex items-center justify-between text-sm text-muted-foreground">
                <span>Lundi chaud / Dimanche froid</span>
                <span>Presence</span>
              </div>

              <div className="overflow-x-auto">
                <div className="min-w-[480px] space-y-2">
                  <div
                    className="grid gap-2 text-xs text-muted-foreground"
                    style={{ gridTemplateColumns: `110px repeat(${attendanceHeatmap.slotLabels.length}, minmax(60px,1fr))` }}
                  >
                    <div>Jour / Slot</div>
                    {attendanceHeatmap.slotLabels.map((slot) => (
                      <div key={slot} className="text-center">
                        {slot}
                      </div>
                    ))}
                  </div>

                  {attendanceHeatmap.dayLabels.map((day, dayIndex) => (
                    <div
                      key={day}
                      className="grid gap-2"
                      style={{ gridTemplateColumns: `110px repeat(${attendanceHeatmap.slotLabels.length}, minmax(60px,1fr))` }}
                    >
                      <div className="flex items-center text-sm font-medium text-foreground">
                        {dayIndex === 0 ? `${day} 🔥` : dayIndex === 6 ? `${day} ❄️` : day}
                      </div>
                      {attendanceHeatmap.slotLabels.map((slot, slotIndex) => {
                        const value = attendanceHeatmap.matrix[dayIndex][slotIndex];
                        return (
                          <div
                            key={`${day}-${slot}`}
                            className={`rounded-md border border-border/60 px-2 py-2 text-center text-xs font-medium transition-all duration-200 hover:scale-[1.03] ${getHeatCellColor(value)}`}
                            title={`${day} ${slot}: ${value} presences`}
                          >
                            {value}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border/60 bg-secondary/30 p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-base font-semibold text-foreground">Activites populaires</p>
                <p className="text-xs text-muted-foreground">Horizontal bar</p>
              </div>

              <div className="space-y-3">
                {popularActivities.items.map((item) => {
                  const width = Math.round((item.value / popularActivities.maxValue) * 100);
                  return (
                    <div key={item.name} className={metricRowClass}>
                      <div className="mb-1 flex items-center justify-between text-sm">
                        <span>{item.name}</span>
                        <span className="text-muted-foreground">{item.value}</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-secondary/80">
                        <div
                          className="h-2.5 rounded-full bg-gradient-to-r from-primary via-amber-500 to-orange-500 transition-all duration-500"
                          style={{ width: `${Math.max(4, width)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={panelClass}>
          <CardHeader className="p-0 pb-5">
            <CardTitle className="flex items-center gap-2 text-3xl font-bold text-foreground">
              <Calendar className="h-6 w-6 text-primary" /> Dernieres Inscriptions
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 p-0">
            {latestInscriptions.length === 0 ? (
              <div className="rounded-xl border border-border/70 bg-secondary/35 p-4 text-muted-foreground">
                Aucune inscription disponible.
              </div>
            ) : (
              latestInscriptions.map((ins) => {
                const s = statusLabel(ins.statut);
                const plan = planOf(ins);
                return (
                  <div
                    key={ins.id}
                    className={listItemClass}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/20 font-semibold text-primary">
                        {(ins.prenom?.[0] || "?").toUpperCase()}
                      </div>
                      <div>
                        <p className="font-semibold text-foreground">
                          {ins.prenom} {ins.nom}
                        </p>
                        <p className="text-sm capitalize text-muted-foreground">{plan}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <Badge className={`${s.cls} border-0`}>{s.label}</Badge>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {getInscriptionDate(ins)?.toLocaleDateString("fr-FR") || "-"}
                      </p>
                    </div>
                  </div>
                );
              })
            )}

            <div className="rounded-xl border border-primary/35 bg-primary/10 p-4 transition-colors duration-200 hover:bg-primary/15">
              <p className="flex items-center gap-2 font-semibold text-primary">
                <TriangleAlert className="h-4 w-4" /> Alertes
              </p>
              <p className="mt-2 text-sm text-foreground/90">
                {kpis.abonnementsARenouveler} abonnements expirent dans les 5 prochains jours.
              </p>
              <p className="mt-1 text-sm text-primary">
                {pendingAlerts} signalements en attente de traitement.
              </p>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card className={chartCardClass}>
          <CardHeader className="p-0 pb-4">
            <CardTitle className="text-3xl font-bold text-foreground">Membres par sexe</CardTitle>
            <p className="text-muted-foreground">Total homme / femme dans la salle</p>
          </CardHeader>
          <CardContent className="h-[320px] p-0">
            <Bar data={genderBarData} options={genderBarOptions} />
          </CardContent>
          <CardContent className="pt-4 px-0">
            <p className="text-sm text-muted-foreground">
              Hommes: {genderTotals.hommes} • Femmes: {genderTotals.femmes} • Total connu: {genderTotals.totalKnown}
            </p>
          </CardContent>
        </Card>

        <Card className={chartCardClass}>
          <CardHeader className="p-0 pb-4">
            <CardTitle className="text-3xl font-bold text-foreground">Courbe CA Mensuel</CardTitle>
            <p className="text-muted-foreground">Comparaison annee en cours vs annee precedente</p>
          </CardHeader>
          <CardContent className="h-[320px] p-0">
            <Line data={caLineData} options={sharedLineOptions} />
          </CardContent>
        </Card>

        <Card className={chartCardClass}>
          <CardHeader className="p-0 pb-4">
            <CardTitle className="text-3xl font-bold text-foreground">Evolution Activite Commerciale</CardTitle>
            <p className="text-muted-foreground">Abonnements et reservations par mois</p>
          </CardHeader>
          <CardContent className="h-[320px] p-0">
            <Line data={activityLineData} options={sharedLineOptions} />
          </CardContent>
        </Card>

        <Card className={chartCardClass}>
          <CardHeader className="p-0 pb-4">
            <CardTitle className="text-3xl font-bold text-foreground">Reservations 30 derniers jours</CardTitle>
            <p className="text-muted-foreground">Tendance quotidienne de frequentation</p>
          </CardHeader>
          <CardContent className="h-[320px] p-0">
            <Line data={reservationsLineData} options={sharedLineOptions} />
          </CardContent>
        </Card>

        <Card className={chartCardClass}>
          <CardHeader className="p-0 pb-4">
            <CardTitle className="text-3xl font-bold text-foreground">Repartition des plans</CardTitle>
            <p className="text-muted-foreground">Mensuel / Trimestriel / Annuel</p>
          </CardHeader>
          <CardContent className="h-[320px] p-0">
            <Doughnut data={plansDoughnutData} options={doughnutOptions} />
          </CardContent>
        </Card>
      </section>

    </div>
  );
}
