"use server"

import { revalidatePath } from "next/cache"
import { requireAdmin } from "@/lib/auth/require-admin"
import type { Json } from "@/lib/supabase/database.types"
import { fetchAll } from "@/lib/supabase/fetch-all"

export type UserWithSubscription = {
  id: string
  name: string | null
  email: string | null
  image_profile: string | null
  deleted_at: string | null
  user_subscriptions: {
    is_active: boolean
    expiration_at: string | null
    entitlement_id: string | null
    last_event_type: string | null
    last_event_at: string | null
  } | null
}

export type UserInfoWorkout = {
  user_id: string | null
  info_workout_data: Json | null
  level_data: Json | null
  gender_data: Json | null
  objectives: Json | null
  equipments_liked: Json | null
  equipments_unliked: Json | null
  exercises_liked: Json | null
  exercises_unliked: Json | null
}

export type ApiTraining = {
  uuid: string | null
  user_uuid: string | null
  date_start: string | null
  date_end: string | null
  created_at: string | null
  sessions_per_week: number | null
  level: string | null
  periodization: Json | null
  divisions: Json | null
}

export type UsersPage = {
  users: UserWithSubscription[]
  total: number
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Valor seguro para dentro de `or(...)` do PostgREST: escapa curingas do LIKE
// e depois aspas/barras da sintaxe de string entre aspas duplas.
function toIlikePattern(term: string) {
  const likeEscaped = term.replace(/[\\%_]/g, "\\$&")
  const quoted = likeEscaped.replace(/[\\"]/g, "\\$&")
  return `"%${quoted}%"`
}

export type UsersFilter = "active-subscription" | "no-training"

export async function getUsers(params: {
  page: number
  pageSize: number
  search?: string
  filter?: UsersFilter
}): Promise<UsersPage> {
  const admin = await requireAdmin()

  const pageSize = Math.min(Math.max(Math.floor(params.pageSize), 1), 100)
  const page = Math.max(Math.floor(params.page), 1)
  const from = (page - 1) * pageSize
  const search = params.search?.trim()

  let query = admin
    .from("user")
    .select("id, name, email, image_profile, deleted_at", { count: "exact" })
    .is("deleted_at", null)

  if (search) {
    const pattern = toIlikePattern(search)
    const filters = [`name.ilike.${pattern}`, `email.ilike.${pattern}`]
    if (UUID_RE.test(search)) filters.push(`id.eq.${search}`)
    query = query.or(filters.join(","))
  }

  if (params.filter === "active-subscription") {
    const now = new Date().toISOString()
    const { data: subs } = await fetchAll((rangeFrom, rangeTo) =>
      admin
        .from("user_subscriptions")
        .select("user_id")
        .eq("is_active", true)
        .or(`expiration_at.is.null,expiration_at.gt.${now}`)
        .range(rangeFrom, rangeTo)
    )
    const activeIds = new Set(
      (subs ?? []).map((s) => s.user_id).filter(Boolean) as string[]
    )

    if (activeIds.size === 0) return { users: [], total: 0 }

    let baseQuery = admin
      .from("user")
      .select("id, name, email, image_profile, deleted_at")
      .is("deleted_at", null)

    if (search) {
      const pattern = toIlikePattern(search)
      const filters = [`name.ilike.${pattern}`, `email.ilike.${pattern}`]
      if (UUID_RE.test(search)) filters.push(`id.eq.${search}`)
      baseQuery = baseQuery.or(filters.join(","))
    }

    const { data: allUsers } = await fetchAll((rangeFrom, rangeTo) =>
      baseQuery.range(rangeFrom, rangeTo)
    )

    const filteredUsers = (allUsers ?? []).filter((u) => activeIds.has(u.id))
    const total = filteredUsers.length
    const paginated = filteredUsers
      .sort(
        (a, b) =>
          (a.name ?? "").localeCompare(b.name ?? "") || a.id.localeCompare(b.id)
      )
      .slice(from, from + pageSize)

    const pagedIds = paginated.map((u) => u.id)
    const subsResult = pagedIds.length
      ? await admin
          .from("user_subscriptions")
          .select(
            "user_id, is_active, expiration_at, entitlement_id, last_event_type, last_event_at"
          )
          .in("user_id", pagedIds)
      : { data: [], error: null }

    if (subsResult.error) throw new Error("Erro ao carregar assinaturas.")

    const subsMap = new Map(
      (subsResult.data ?? []).map((s) => [s.user_id, s])
    )

    return {
      total,
      users: paginated.map((u) => ({
        ...u,
        user_subscriptions: subsMap.get(u.id) ?? null,
      })),
    }
  }

  if (params.filter === "no-training") {
    const { data: trainings } = await fetchAll((rangeFrom, rangeTo) =>
      admin.from("api.training").select("user_uuid").range(rangeFrom, rangeTo)
    )
    const withTraining = new Set(
      (trainings ?? []).map((t) => t.user_uuid).filter(Boolean)
    )

    // Buscar todos os usuários não-deletados em memória para evitar URL gigante
    // com centenas/milhares de UUIDs no .not("id","in",...)
    let baseQuery = admin
      .from("user")
      .select("id, name, email, image_profile, deleted_at")
      .is("deleted_at", null)

    if (search) {
      const pattern = toIlikePattern(search)
      const filters = [`name.ilike.${pattern}`, `email.ilike.${pattern}`]
      if (UUID_RE.test(search)) filters.push(`id.eq.${search}`)
      baseQuery = baseQuery.or(filters.join(","))
    }

    const { data: allUsers } = await fetchAll((rangeFrom, rangeTo) =>
      baseQuery.range(rangeFrom, rangeTo)
    )

    const usersWithoutTraining = (allUsers ?? []).filter(
      (u) => !withTraining.has(u.id)
    )
    const total = usersWithoutTraining.length
    const paginated = usersWithoutTraining
      .sort(
        (a, b) =>
          (a.name ?? "").localeCompare(b.name ?? "") || a.id.localeCompare(b.id)
      )
      .slice(from, from + pageSize)

    const pagedIds = paginated.map((u) => u.id)
    const subsResult = pagedIds.length
      ? await admin
          .from("user_subscriptions")
          .select(
            "user_id, is_active, expiration_at, entitlement_id, last_event_type, last_event_at"
          )
          .in("user_id", pagedIds)
      : { data: [], error: null }

    if (subsResult.error) throw new Error("Erro ao carregar assinaturas.")

    const subsMap = new Map(
      (subsResult.data ?? []).map((s) => [s.user_id, s])
    )

    return {
      total,
      users: paginated.map((u) => ({
        ...u,
        user_subscriptions: subsMap.get(u.id) ?? null,
      })),
    }
  }

  const usersResult = await query
    .order("name")
    .order("id")
    .range(from, from + pageSize - 1)

  if (usersResult.error) throw new Error("Erro ao carregar usuários.")

  const users = usersResult.data ?? []
  const ids = users.map((u) => u.id)

  const subsResult = ids.length
    ? await admin
        .from("user_subscriptions")
        .select(
          "user_id, is_active, expiration_at, entitlement_id, last_event_type, last_event_at"
        )
        .in("user_id", ids)
    : { data: [], error: null }

  if (subsResult.error) throw new Error("Erro ao carregar assinaturas.")

  const subsMap = new Map((subsResult.data ?? []).map((s) => [s.user_id, s]))

  return {
    total: usersResult.count ?? 0,
    users: users.map((u) => ({
      ...u,
      user_subscriptions: subsMap.get(u.id) ?? null,
    })),
  }
}

// Liga/desliga a evolução automática de treino (workflow n8n das 6h) do usuário.
export async function setUserAutoEvolution(userId: string, enabled: boolean) {
  const admin = await requireAdmin()

  if (!UUID_RE.test(userId) || typeof enabled !== "boolean") {
    throw new Error("Dados inválidos.")
  }

  const { data, error } = await admin
    .from("user")
    .update({ auto_evolution_enabled: enabled })
    .eq("id", userId)
    .select("id")

  if (error) throw new Error("Erro ao atualizar a evolução automática.")
  if (!data?.length) throw new Error("Usuário não encontrado.")

  revalidatePath(`/users/${userId}`)
}

export async function getUserById(id: string) {
  const admin = await requireAdmin()

  const [userResult, infoResult, subResult, trainingResult] = await Promise.all(
    [
      admin.from("user").select("*").eq("id", id).single(),
      admin
        .from("backend.user_info_workout")
        .select("*")
        .eq("user_id", id)
        .maybeSingle(),
      admin
        .from("user_subscriptions")
        .select("*")
        .eq("user_id", id)
        .maybeSingle(),
      admin
        .from("api.training")
        .select("*")
        .eq("user_uuid", id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]
  )

  if (userResult.error) throw new Error("Erro ao carregar usuário.")

  return {
    user: userResult.data,
    infoWorkout: infoResult.data as UserInfoWorkout | null,
    subscription: subResult.data,
    training: trainingResult.data as ApiTraining | null,
  }
}
