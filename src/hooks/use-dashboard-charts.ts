"use client"

import { keepPreviousData, useQuery } from "@tanstack/react-query"
import {
  getChartBundle,
  getTrainingLevelDistribution,
  type ChartBundle,
  type ChartPeriod,
} from "@/actions/dashboard.actions"

export type { ChartPeriod }

export function useNewTrainingsChart(period: ChartPeriod) {
  return useQuery({
    queryKey: ["dashboard-charts", period],
    queryFn: () => getChartBundle(period),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
    select: (d: ChartBundle) => d.trainings,
  })
}

export function useNewSubscriptionsChart(period: ChartPeriod) {
  return useQuery({
    queryKey: ["dashboard-charts", period],
    queryFn: () => getChartBundle(period),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
    select: (d: ChartBundle) => d.subscriptions,
  })
}

export function useTrainingLevelDistribution() {
  return useQuery({
    queryKey: ["dashboard-training-level"],
    queryFn: getTrainingLevelDistribution,
    staleTime: 5 * 60 * 1000,
  })
}
