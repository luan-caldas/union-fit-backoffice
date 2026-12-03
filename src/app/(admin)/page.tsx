import { Users, CreditCard, Dumbbell } from "lucide-react"
import { Header } from "@/components/layout/header"
import { DashboardMetricCard } from "@/components/dashboard/dashboard-metric-card"
import { DashboardChartsSection } from "@/components/dashboard/dashboard-charts-section"
import { DashboardTrainingLevelChart } from "@/components/dashboard/dashboard-training-level-chart"
import { requireAdmin } from "@/lib/auth/require-admin"
import { fetchAll } from "@/lib/supabase/fetch-all"

async function getDashboardMetrics() {
  const admin = await requireAdmin()

  const now = new Date().toISOString()

  const [usersResult, activeSubsResult] = await Promise.all([
    admin
      .from("user")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null),
    admin
      .from("user_subscriptions")
      .select("*", { count: "exact", head: true })
      .eq("is_active", true)
      .or(`expiration_at.is.null,expiration_at.gt.${now}`),
  ])

  if (usersResult.error) throw new Error("Erro ao carregar métricas.")
  if (activeSubsResult.error) throw new Error("Erro ao carregar métricas.")

  const totalUsers = usersResult.count ?? 0
  const activeSubscriptions = activeSubsResult.count ?? 0

  const { data: trainingsData, error: trainingsError } = await fetchAll((from, to) =>
    admin.from("api.training").select("user_uuid").range(from, to)
  )
  if (trainingsError) throw new Error("Erro ao carregar métricas.")

  const distinctUsersWithTraining = new Set(
    (trainingsData ?? []).map((t) => t.user_uuid).filter(Boolean)
  ).size
  const usersWithoutTraining = Math.max(0, totalUsers - distinctUsersWithTraining)

  return { totalUsers, activeSubscriptions, usersWithoutTraining }
}

export default async function DashboardPage() {
  const { totalUsers, activeSubscriptions, usersWithoutTraining } =
    await getDashboardMetrics()

  return (
    <>
      <Header title="Dashboard" />
      <main className="flex-1 overflow-y-auto p-6">
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <DashboardMetricCard
              icon={<Users className="h-5 w-5 text-brand-500" />}
              label="Usuários"
              value={totalUsers}
              href="/users"
            />
            <DashboardMetricCard
              icon={<CreditCard className="h-5 w-5 text-brand-500" />}
              label="Assinaturas ativas"
              value={activeSubscriptions}
              href="/users?filter=active-subscription"
            />
            <DashboardMetricCard
              icon={<Dumbbell className="h-5 w-5 text-brand-500" />}
              label="Sem treino"
              value={usersWithoutTraining}
              href="/users?filter=no-training"
            />
          </div>
          <DashboardChartsSection />
          <DashboardTrainingLevelChart />
        </div>
      </main>
    </>
  )
}
