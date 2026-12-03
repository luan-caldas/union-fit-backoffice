"use client"

import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Users, X } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { UsersFilters } from "./users-filters"
import { useUsers } from "@/hooks/use-users"
import { truncateUuid } from "@/lib/utils/format"
import type { UserWithSubscription, UsersFilter } from "@/actions/users.actions"

const FILTER_LABELS: Record<UsersFilter, string> = {
  "active-subscription": "Assinatura ativa",
  "no-training": "Sem treino",
}

function isSubscriptionActive(
  sub: UserWithSubscription["user_subscriptions"]
): boolean {
  if (!sub) return false
  if (!sub.is_active) return false
  if (sub.expiration_at && new Date(sub.expiration_at) < new Date()) return false
  return true
}

const PAGE_SIZE = 50

export function UsersTable() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const rawFilter = searchParams.get("filter")
  const filter = (rawFilter && rawFilter in FILTER_LABELS ? rawFilter : undefined) as UsersFilter | undefined

  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [page, setPage] = useState(1)

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [search])

  // Reset page when filter changes
  useEffect(() => {
    const t = setTimeout(() => setPage(1), 0)
    return () => clearTimeout(t)
  }, [filter])

  const { data, isLoading, isFetching } = useUsers({
    page,
    pageSize: PAGE_SIZE,
    search: debouncedSearch,
    filter,
  })

  const users = data?.users ?? []
  const total = data?.total ?? 0
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <UsersFilters search={search} onSearchChange={setSearch} />
        {filter && (
          <span className="flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
            {FILTER_LABELS[filter]}
            <button
              onClick={() => router.push("/users")}
              className="ml-0.5 rounded-full p-0.5 hover:bg-brand-100 transition-colors"
              aria-label="Remover filtro"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        )}
      </div>

      <div
        className={`rounded-lg border border-border bg-white overflow-hidden ${isFetching && !isLoading ? "opacity-60" : ""}`}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10" />
              <TableHead>Nome</TableHead>
              <TableHead>E-mail</TableHead>
              <TableHead>ID</TableHead>
              <TableHead>Assinatura</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-8 w-8 rounded-full" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-44" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
                </TableRow>
              ))
            ) : users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-14 text-center">
                  <Users className="mx-auto h-8 w-8 text-muted-foreground/50 mb-3" />
                  <p className="font-medium text-foreground">Nenhum usuário encontrado</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Tente ajustar os filtros de busca
                  </p>
                </TableCell>
              </TableRow>
            ) : (
              users.map((user) => {
                const active = isSubscriptionActive(user.user_subscriptions)
                return (
                  <TableRow
                    key={user.id}
                    className="cursor-pointer hover:bg-surface-lowest"
                    onClick={() => router.push(`/users/${user.id}`)}
                  >
                    <TableCell>
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={user.image_profile ?? undefined} />
                        <AvatarFallback className="text-xs bg-brand-100 text-brand-700">
                          {(user.name ?? user.email ?? "?")[0].toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    </TableCell>
                    <TableCell className="font-medium">
                      {user.name ?? <span className="text-muted-foreground italic">Sem nome</span>}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {user.email ?? "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {truncateUuid(user.id)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={active ? "default" : "secondary"}
                        className={active ? "bg-green-100 text-green-700 hover:bg-green-100" : ""}
                      >
                        {active ? "Ativo" : "Inativo"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {!isLoading && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            {total} usuário{total !== 1 ? "s" : ""}
          </p>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              Página {Math.min(page, totalPages)} de {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Próxima
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
