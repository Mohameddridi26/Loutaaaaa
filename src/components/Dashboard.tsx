import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { Calendar, DollarSign, TrendingUp, TrendingDown, Users, AlertTriangle, Clock } from "lucide-react";
import { useAbonnements } from "@/contexts/AbonnementsContext";
import { useReservations } from "@/contexts/ReservationsContext";
import { useSeances } from "@/contexts/SeancesContext";
import { useReports } from "@/contexts/ReportsContext";
import { api } from "@/lib/api";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  BarElement,
  Tooltip,
  Legend,
  Filler,
  type ChartOptions,
} from "chart.js";
import { Line, Doughnut, Bar } from "react-chartjs-2";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, ArcElement, BarElement, Tooltip, Legend, Filler);

type Trend = "up" | "down" | "neutral";

interface PublicStats {
  membresActifs: number;
  coachesExperts: number;
  coursSemaine: number;
}

const formatCurrency = (amount: number) =>
  `${Math.round(amount).toLocaleString("fr-FR")} DT`;

const MONTH_LABELS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"];

const toDate = (value: string | null | undefined): Date | null => {
  if (!value) return null;
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
};

const hslVar = (cssVar: string, alpha = 1) =>
  alpha < 1 ? `hsl(var(${cssVar}) / ${alpha})` : `hsl(var(${cssVar}))`;

const resolveThemeColor = (cssVarName: string, alpha = 1) => {
  if (typeof window === "undefined") {
    return alpha < 1 ? `hsl(var(${cssVarName}) / ${alpha})` : `hsl(var(${cssVarName}))`;
  }
  const raw = getComputedStyle(document.documentElement).getPropertyValue(cssVarName).trim();
  if (!raw) {
    return alpha < 1 ? `hsl(var(${cssVarName}) / ${alpha})` : `hsl(var(${cssVarName}))`;
  }
  return alpha < 1 ? `hsl(${raw} / ${alpha})` : `hsl(${raw})`;
};

const isSameDay = (value: Date, target: Date) =>
  value.getFullYear() === target.getFullYear() &&
  value.getMonth() === target.getMonth() &&
  value.getDate() === target.getDate();

const isSameMonth = (value: Date, target: Date) =>
  value.getFullYear() === target.getFullYear() &&
  value.getMonth() === target.getMonth();

const isSameYear = (value: Date, target: Date) =>
  value.getFullYear() === target.getFullYear();

const getTrend = (current: number, previous: number): { trend: Trend; change: string } => {
  if (previous <= 0 && current > 0) return { trend: "up", change: "+100%" };
  if (previous <= 0 && current <= 0) return { trend: "neutral", change: "0%" };
  const delta = ((current - previous) / previous) * 100;
  if (delta > 0.5) return { trend: "up", change: `+${delta.toFixed(1)}%` };
  if (delta < -0.5) return { trend: "down", change: `${delta.toFixed(1)}%` };
  return { trend: "neutral", change: "Stable" };
};

const getStaggerStyle = (index: number) => ({
  animationDelay: `${Math.min(index, 10) * 90}ms`,
});

const Dashboard = () => {
  const { abonnements } = useAbonnements();
  const { reservations } = useReservations();
  const { seances } = useSeances();
  const { reports } = useReports();
  const [publicStats, setPublicStats] = useState<PublicStats>({
    membresActifs: 0,
    coachesExperts: 0,
    coursSemaine: 0,
  });

  useEffect(() => {
    let cancelled = false;
    const fetchPublicStats = async () => {
      try {
        const response = await api.get<{ stats?: Partial<PublicStats> }>("/api/users/public-stats");
        if (!cancelled && response.success && response.stats) {
          setPublicStats({
            membresActifs: Number(response.stats.membresActifs ?? 0),
            coachesExperts: Number(response.stats.coachesExperts ?? 0),
            coursSemaine: Number(response.stats.coursSemaine ?? 0),
          });
        }
      } catch {
        if (!cancelled) {
          setPublicStats({ membresActifs: 0, coachesExperts: 0, coursSemaine: 0 });
        }
      }
    };

    fetchPublicStats();
    return () => {
      cancelled = true;
    };
  }, []);

  const chartColors = useMemo(
    () => ({
      primary: resolveThemeColor("--primary"),
      primaryStrong: resolveThemeColor("--primary", 0.95),
      primarySoft: resolveThemeColor("--primary", 0.22),
      primaryMuted: resolveThemeColor("--primary", 0.5),
      foreground: resolveThemeColor("--foreground"),
      muted: resolveThemeColor("--muted-foreground"),
      mutedSoft: resolveThemeColor("--muted-foreground", 0.35),
      border: resolveThemeColor("--border", 0.75),
      danger: resolveThemeColor("--destructive"),
    }),
    []
  );

  const metrics = useMemo(() => {
    const today = new Date();
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const currentMonthDate = new Date(today.getFullYear(), today.getMonth(), 1);
    const previousMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const currentYear = today.getFullYear();
    const previousYear = currentYear - 1;

    const revenuJour = abonnements.reduce((sum, item) => {
      const d = toDate(item.dateDebut);
      if (!d) return sum;
      return isSameDay(d, today) ? sum + Number(item.prix || 0) : sum;
    }, 0);

    const revenuHier = abonnements.reduce((sum, item) => {
      const d = toDate(item.dateDebut);
      if (!d) return sum;
      return isSameDay(d, yesterday) ? sum + Number(item.prix || 0) : sum;
    }, 0);

    const revenuMois = abonnements.reduce((sum, item) => {
      const d = toDate(item.dateDebut);
      if (!d) return sum;
      return isSameMonth(d, currentMonthDate) ? sum + Number(item.prix || 0) : sum;
    }, 0);

    const revenuMoisPrecedent = abonnements.reduce((sum, item) => {
      const d = toDate(item.dateDebut);
      if (!d) return sum;
      return isSameMonth(d, previousMonthDate) ? sum + Number(item.prix || 0) : sum;
    }, 0);

    const revenuAnnee = abonnements.reduce((sum, item) => {
      const d = toDate(item.dateDebut);
      if (!d) return sum;
      return isSameYear(d, today) ? sum + Number(item.prix || 0) : sum;
    }, 0);

    const revenuAnneePrecedente = abonnements.reduce((sum, item) => {
      const d = toDate(item.dateDebut);
      if (!d) return sum;
      return d.getFullYear() === previousYear ? sum + Number(item.prix || 0) : sum;
    }, 0);

    const caMensuelAnnee = Array.from({ length: 12 }, () => 0);
    const caMensuelAnneePrecedente = Array.from({ length: 12 }, () => 0);
    const abonnementsMensuels = Array.from({ length: 12 }, () => 0);

    abonnements.forEach((item) => {
      const dateDebut = toDate(item.dateDebut);
      if (!dateDebut) return;
      const month = dateDebut.getMonth();
      const montant = Number(item.prix || 0);
      if (dateDebut.getFullYear() === currentYear) {
        caMensuelAnnee[month] += montant;
        abonnementsMensuels[month] += 1;
      } else if (dateDebut.getFullYear() === previousYear) {
        caMensuelAnneePrecedente[month] += montant;
      }
    });

    const reservationsMensuelles = Array.from({ length: 12 }, () => 0);
    reservations.forEach((r) => {
      const d = toDate(r.dateReservation);
      if (!d || d.getFullYear() !== currentYear) return;
      reservationsMensuelles[d.getMonth()] += 1;
    });

    const typeCounts = {
      Mensuel: abonnements.filter((a) => a.type === "Mensuel").length,
      Trimestriel: abonnements.filter((a) => a.type === "Trimestriel").length,
      Annuel: abonnements.filter((a) => a.type === "Annuel").length,
    };

    const statusCounts = {
      actif: abonnements.filter((a) => a.statut === "actif").length,
      a_renouveler: abonnements.filter((a) => a.statut === "a_renouveler").length,
      expire: abonnements.filter((a) => a.statut === "expire").length,
      suspendu: abonnements.filter((a) => a.statut === "suspendu").length,
    };

    const capacityTotal = seances.reduce((sum, s) => sum + Number(s.capaciteMax || 0), 0);
    const enrolledTotal = seances.reduce((sum, s) => sum + Number(s.inscrits || 0), 0);
    const tauxOccupation = capacityTotal > 0 ? (enrolledTotal / capacityTotal) * 100 : 0;

    const retentionBase = statusCounts.actif + statusCounts.a_renouveler + statusCounts.expire;
    const tauxRetention = retentionBase > 0 ? (statusCounts.actif / retentionBase) * 100 : 0;

    const peakHours = new Map<string, number>();
    seances.forEach((s) => {
      const hour = s.heureDebut?.slice(0, 2);
      if (!hour) return;
      const key = `${hour}h-${String((Number(hour) + 1) % 24).padStart(2, "0")}h`;
      peakHours.set(key, (peakHours.get(key) || 0) + Number(s.inscrits || 0));
    });
    let heurePointe = "N/A";
    let peakValue = 0;
    peakHours.forEach((val, key) => {
      if (val > peakValue) {
        peakValue = val;
        heurePointe = key;
      }
    });

    const reportCounts = {
      en_attente: reports.filter((r) => r.statut === "en_attente").length,
      en_cours: reports.filter((r) => r.statut === "en_cours").length,
      resolu: reports.filter((r) => r.statut === "resolu").length,
      rejete: reports.filter((r) => r.statut === "rejete").length,
    };

    const trenteDerniersJours = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (29 - i));
      return d;
    });
    const reservations30j = trenteDerniersJours.map((day) => {
      return reservations.filter((r) => {
        const dr = toDate(r.dateReservation);
        return dr ? isSameDay(dr, day) : false;
      }).length;
    });
    const labels30j = trenteDerniersJours.map((d) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`);

    const membresActifs = new Set(
      abonnements
        .filter((item) => item.statut === "actif")
        .map((item) => item.membreId)
    ).size;

    const abonnementsActifs = abonnements.filter((item) => item.statut === "actif").length;
    const aRenouveler = abonnements.filter((item) => item.statut === "a_renouveler").length;

    const recentInscriptions = [...abonnements]
      .sort((a, b) => b.dateDebut.localeCompare(a.dateDebut))
      .slice(0, 4)
      .map((item) => ({
        id: item.id,
        name: item.membreNom || "Membre",
        plan: item.type,
        date: item.dateDebut,
        status: item.statut,
      }));

    return {
      revenuJour,
      revenuMois,
      revenuAnnee,
      membresActifs,
      abonnementsActifs,
      aRenouveler,
      recentInscriptions,
      trendJour: getTrend(revenuJour, revenuHier),
      trendMois: getTrend(revenuMois, revenuMoisPrecedent),
      trendAnnee: getTrend(revenuAnnee, revenuAnneePrecedente),
      tauxOccupation,
      tauxRetention,
      heurePointe,
      caMensuelAnnee,
      caMensuelAnneePrecedente,
      abonnementsMensuels,
      reservationsMensuelles,
      typeCounts,
      statusCounts,
      reportCounts,
      labels30j,
      reservations30j,
    };
  }, [abonnements, reservations, seances, reports]);

  const stats = [
    {
      title: "CA du Jour",
      value: formatCurrency(metrics.revenuJour),
      change: metrics.trendJour.change,
      trend: metrics.trendJour.trend,
      icon: DollarSign,
      description: "Comparé à hier",
    },
    {
      title: "CA du Mois",
      value: formatCurrency(metrics.revenuMois),
      change: metrics.trendMois.change,
      trend: metrics.trendMois.trend,
      icon: TrendingUp,
      description: "Comparé au mois précédent",
    },
    {
      title: "CA de l'Année",
      value: formatCurrency(metrics.revenuAnnee),
      change: metrics.trendAnnee.change,
      trend: metrics.trendAnnee.trend,
      icon: Calendar,
      description: "Comparé à l'année précédente",
    },
    {
      title: "Membres Actifs",
      value: String(publicStats.membresActifs || metrics.membresActifs),
      change: `${metrics.abonnementsActifs} abonnements actifs`,
      trend: "neutral" as Trend,
      icon: Users,
      description: "Base membres actuellement active",
    },
    {
      title: "Coachs Experts",
      value: String(publicStats.coachesExperts),
      change: `${seances.length} séance(s) planifiées`,
      trend: "neutral" as Trend,
      icon: Users,
      description: "Nombre de coachs en base",
    },
    {
      title: "Cours / Semaine",
      value: String(publicStats.coursSemaine),
      change: `${reservations.length} réservation(s) totales`,
      trend: "neutral" as Trend,
      icon: Calendar,
      description: "Séances prévues sur 7 jours",
    },
    {
      title: "Taux de Rétention",
      value: `${metrics.tauxRetention.toFixed(1)}%`,
      change: `${metrics.statusCounts.expire} expirés`,
      trend: metrics.tauxRetention >= 60 ? ("up" as Trend) : ("down" as Trend),
      icon: TrendingUp,
      description: "Actifs / (Actifs + expirés + à renouveler)",
    },
    {
      title: "Heure de Pointe",
      value: metrics.heurePointe,
      change: `${metrics.tauxOccupation.toFixed(1)}% occupation`,
      trend: "neutral" as Trend,
      icon: Clock,
      description: "Créneau le plus fréquenté",
    },
  ];

  const commonScales = {
    x: {
      ticks: { color: chartColors.muted, maxRotation: 0 },
      grid: { color: chartColors.border, drawBorder: false },
    },
    y: {
      ticks: { color: chartColors.muted },
      grid: { color: chartColors.border, drawBorder: false },
    },
  };

  const commonPlugins = {
    legend: {
      position: "top" as const,
      labels: {
        color: chartColors.foreground,
        boxWidth: 26,
        boxHeight: 10,
        usePointStyle: true,
        pointStyle: "line" as const,
        padding: 16,
      },
    },
    tooltip: {
      backgroundColor: resolveThemeColor("--card", 0.96),
      borderColor: chartColors.border,
      borderWidth: 1,
      titleColor: chartColors.foreground,
      bodyColor: chartColors.foreground,
      padding: 12,
      displayColors: true,
    },
  };

  const lineOptions: ChartOptions<"line"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: commonPlugins,
    scales: commonScales,
  };

  const barOptions: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: commonPlugins,
    scales: commonScales,
  };

  const doughnutOptions: ChartOptions<"doughnut"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: commonPlugins,
  };

  const caMensuelData = {
    labels: MONTH_LABELS,
    datasets: [
      {
        label: "CA année en cours",
        data: metrics.caMensuelAnnee,
        borderColor: chartColors.primaryStrong,
        backgroundColor: chartColors.primarySoft,
        fill: true,
        tension: 0.4,
        borderWidth: 3,
        pointRadius: 2,
        pointHoverRadius: 5,
        pointBackgroundColor: chartColors.primaryStrong,
      },
      {
        label: "CA année précédente",
        data: metrics.caMensuelAnneePrecedente,
        borderColor: chartColors.mutedSoft,
        backgroundColor: "transparent",
        fill: false,
        tension: 0.4,
        borderDash: [6, 6],
        borderWidth: 2,
        pointRadius: 1.5,
        pointHoverRadius: 4,
      },
    ],
  };

  const abonnementsVsReservationsData = {
    labels: MONTH_LABELS,
    datasets: [
      {
        label: "Nouveaux abonnements",
        data: metrics.abonnementsMensuels,
        borderColor: chartColors.primaryStrong,
        backgroundColor: chartColors.primarySoft,
        fill: true,
        tension: 0.3,
        borderWidth: 3,
        pointRadius: 2,
        pointHoverRadius: 5,
      },
      {
        label: "Réservations",
        data: metrics.reservationsMensuelles,
        borderColor: chartColors.primaryMuted,
        backgroundColor: "transparent",
        fill: false,
        tension: 0.3,
        borderWidth: 2.5,
        pointRadius: 2,
        pointHoverRadius: 5,
      },
    ],
  };

  const reservations30jData = {
    labels: metrics.labels30j,
    datasets: [
      {
        label: "Réservations quotidiennes",
        data: metrics.reservations30j,
        borderColor: chartColors.primaryStrong,
        backgroundColor: chartColors.primarySoft,
        fill: true,
        tension: 0.25,
        borderWidth: 2.5,
        pointRadius: 1.5,
        pointHoverRadius: 4,
      },
    ],
  };

  const typeAbonnementData = {
    labels: ["Mensuel", "Trimestriel", "Annuel"],
    datasets: [
      {
        data: [metrics.typeCounts.Mensuel, metrics.typeCounts.Trimestriel, metrics.typeCounts.Annuel],
        backgroundColor: [chartColors.primaryStrong, chartColors.primaryMuted, chartColors.mutedSoft],
        borderColor: [chartColors.border, chartColors.border, chartColors.border],
        borderWidth: 1,
        hoverOffset: 8,
      },
    ],
  };

  const statutAbonnementData = {
    labels: ["Actif", "À renouveler", "Expiré", "Suspendu"],
    datasets: [
      {
        label: "Nombre",
        data: [
          metrics.statusCounts.actif,
          metrics.statusCounts.a_renouveler,
          metrics.statusCounts.expire,
          metrics.statusCounts.suspendu,
        ],
        backgroundColor: [chartColors.primaryStrong, chartColors.primaryMuted, chartColors.danger, chartColors.mutedSoft],
        borderRadius: 8,
      },
    ],
  };

  const reportsData = {
    labels: ["En attente", "En cours", "Résolu", "Rejeté"],
    datasets: [
      {
        data: [
          metrics.reportCounts.en_attente,
          metrics.reportCounts.en_cours,
          metrics.reportCounts.resolu,
          metrics.reportCounts.rejete,
        ],
        backgroundColor: [chartColors.primaryMuted, chartColors.primaryStrong, chartColors.mutedSoft, chartColors.danger],
        borderColor: [chartColors.border, chartColors.border, chartColors.border, chartColors.border],
        borderWidth: 1,
        hoverOffset: 8,
      },
    ],
  };

  return (
    <section id="dashboard" className="section-padding">
      <div className="container mx-auto">
        {/* Section Header */}
        <div className="text-center mb-12 space-y-4 animate-fade-in-up">
          <p className="text-primary uppercase tracking-widest text-sm font-semibold">
            Tableau de Bord
          </p>
          <h2 className="font-display text-4xl md:text-5xl font-bold">
            Statistiques & <span className="text-gradient-gold">Reporting</span>
          </h2>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Visualisez les données clés de votre salle de sport pour prendre 
            des décisions éclairées.
          </p>
        </div>

        {/* Stats Grid */}
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-6 mb-12">
          {stats.map((stat, index) => (
            <div
              key={stat.title}
              className="dashboard-stat dashboard-stat-animated animate-fade-in-up card-hover-lift"
              style={getStaggerStyle(index)}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                  <stat.icon className="w-6 h-6 text-primary" />
                </div>
                <span
                  className={`text-sm font-medium flex items-center gap-1 ${
                    stat.trend === "up"
                      ? "text-green-500"
                      : stat.trend === "down"
                      ? "text-red-500"
                      : "text-muted-foreground"
                  }`}
                >
                  {stat.trend === "up" && <TrendingUp className="w-4 h-4" />}
                  {stat.trend === "down" && <TrendingDown className="w-4 h-4" />}
                  {stat.change}
                </span>
              </div>
              <p className="font-display text-3xl font-bold mb-1">{stat.value}</p>
              <p className="text-muted-foreground text-sm">{stat.title}</p>
              <p className="text-muted-foreground/60 text-xs mt-2">{stat.description}</p>
            </div>
          ))}
        </div>

        {/* Bottom Grid */}
        <div className="grid lg:grid-cols-2 gap-8">
          <div className="glass-card dashboard-panel p-6 animate-fade-in-up card-hover-lift" style={getStaggerStyle(1)}>
            <h3 className="font-display text-xl font-bold mb-4">Courbe CA Mensuel</h3>
            <p className="text-sm text-muted-foreground mb-4">Comparaison année en cours vs année précédente</p>
            <div className="h-72 chart-shell">
              <Line data={caMensuelData} options={lineOptions} />
            </div>
          </div>

          <div className="glass-card dashboard-panel p-6 animate-fade-in-up card-hover-lift" style={getStaggerStyle(2)}>
            <h3 className="font-display text-xl font-bold mb-4">Évolution Activité Commerciale</h3>
            <p className="text-sm text-muted-foreground mb-4">Abonnements et réservations par mois</p>
            <div className="h-72 chart-shell">
              <Line data={abonnementsVsReservationsData} options={lineOptions} />
            </div>
          </div>

          <div className="glass-card dashboard-panel p-6 animate-fade-in-up card-hover-lift" style={getStaggerStyle(3)}>
            <h3 className="font-display text-xl font-bold mb-4">Réservations 30 derniers jours</h3>
            <p className="text-sm text-muted-foreground mb-4">Tendance quotidienne de fréquentation</p>
            <div className="h-72 chart-shell">
              <Line data={reservations30jData} options={lineOptions} />
            </div>
          </div>

          <div className="glass-card dashboard-panel p-6 animate-fade-in-up card-hover-lift" style={getStaggerStyle(4)}>
            <h3 className="font-display text-xl font-bold mb-4">Répartition des plans</h3>
            <p className="text-sm text-muted-foreground mb-4">Mensuel / Trimestriel / Annuel</p>
            <div className="h-72 chart-shell">
              <Doughnut data={typeAbonnementData} options={doughnutOptions} />
            </div>
          </div>

          <div className="glass-card dashboard-panel p-6 animate-fade-in-up card-hover-lift" style={getStaggerStyle(5)}>
            <h3 className="font-display text-xl font-bold mb-4">Statut des abonnements</h3>
            <p className="text-sm text-muted-foreground mb-4">Actifs, expirés, renouvellement, suspendus</p>
            <div className="h-72 chart-shell">
              <Bar data={statutAbonnementData} options={barOptions} />
            </div>
          </div>

          <div className="glass-card dashboard-panel p-6 animate-fade-in-up card-hover-lift" style={getStaggerStyle(6)}>
            <h3 className="font-display text-xl font-bold mb-4">Signalements</h3>
            <p className="text-sm text-muted-foreground mb-4">État de traitement des tickets</p>
            <div className="h-72 chart-shell">
              <Doughnut data={reportsData} options={doughnutOptions} />
            </div>
          </div>

          {/* Subscription Distribution */}
          <div className="glass-card dashboard-panel p-6 animate-fade-in-up card-hover-lift" style={getStaggerStyle(7)}>
            <h3 className="font-display text-xl font-bold mb-6">Répartition Abonnements</h3>
            <div className="space-y-4">
              {[
                { type: "Mensuel", percentage: metrics.typeCounts.Mensuel },
                { type: "Trimestriel", percentage: metrics.typeCounts.Trimestriel },
                { type: "Annuel", percentage: metrics.typeCounts.Annuel },
              ].map((item) => {
                const total = metrics.typeCounts.Mensuel + metrics.typeCounts.Trimestriel + metrics.typeCounts.Annuel;
                const percent = total > 0 ? Math.round((item.percentage / total) * 100) : 0;
                return (
                <div key={item.type}>
                  <div className="flex justify-between text-sm mb-2">
                    <span className="text-muted-foreground">{item.type}</span>
                    <span className="font-semibold">{percent}%</span>
                  </div>
                  <div className="h-3 bg-secondary rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        item.type === "Mensuel"
                          ? "bg-primary"
                          : item.type === "Trimestriel"
                          ? "bg-primary/70"
                          : "bg-muted-foreground/50"
                      }`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              )})}
            </div>

            <div className="mt-8 pt-6 border-t border-border grid grid-cols-2 gap-4">
              <div className="rounded-xl bg-secondary/30 p-4">
                <p className="text-muted-foreground text-sm">Abonnements actifs</p>
                <p className="font-display text-2xl font-bold mt-1">{metrics.abonnementsActifs}</p>
              </div>
              <div className="rounded-xl bg-secondary/30 p-4">
                <p className="text-muted-foreground text-sm">À renouveler</p>
                <p className="font-display text-2xl font-bold mt-1">{metrics.aRenouveler}</p>
              </div>
            </div>
          </div>

          {/* Recent Inscriptions */}
          <div className="glass-card dashboard-panel p-6 animate-fade-in-up card-hover-lift" style={getStaggerStyle(8)}>
            <h3 className="font-display text-xl font-bold mb-6 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-primary" />
              Dernières Inscriptions
            </h3>
            <div className="space-y-4">
              {metrics.recentInscriptions.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between p-4 bg-secondary/30 rounded-xl hover:bg-secondary/50 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center font-display font-bold text-primary">
                      {member.name.charAt(0)}
                    </div>
                    <div>
                      <p className="font-semibold">{member.name}</p>
                      <p className="text-muted-foreground text-sm">{member.plan}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-block px-2 py-1 rounded-full text-xs font-medium ${
                        member.status === "actif"
                          ? "bg-green-500/20 text-green-500"
                          : "bg-yellow-500/20 text-yellow-500"
                      }`}
                    >
                      {member.status === "actif" ? "Actif" : "À renouveler"}
                    </span>
                    <p className="text-muted-foreground text-xs mt-1">{member.date}</p>
                  </div>
                </div>
              ))}
              {metrics.recentInscriptions.length === 0 && (
                <p className="text-sm text-muted-foreground">Aucune inscription récente à afficher.</p>
              )}
            </div>

            {/* Alerts */}
            <Link to="/abonnements" className="block mt-6">
              <div className="p-4 bg-primary/10 border border-primary/30 rounded-xl hover:bg-primary/15 transition-colors">
                <p className="text-sm font-semibold text-primary mb-1 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  Alertes
                </p>
                <p className="text-muted-foreground text-sm">
                  {metrics.aRenouveler} abonnement(s) à traiter rapidement.
                </p>
                <p className="text-primary text-xs font-medium mt-2">Voir la gestion des abonnements →</p>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Dashboard;
