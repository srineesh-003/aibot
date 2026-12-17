"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useMarketingMemory } from "@/context/MarketingMemoryContext";
import { OverviewPage } from "@/components/pages/OverviewPage";
import { BrandProfilePage } from "@/components/pages/BrandProfilePage";
import { ContentLibraryPage } from "@/components/pages/ContentLibraryPage";
import { ContentStrategyPage } from "@/components/pages/ContentStrategyPage";
import { SocialStudioPage } from "@/components/pages/SocialStudioPage";
import { LinkedInPage } from "@/components/pages/LinkedInPage";
import { ContentCalendarPage } from "@/components/pages/ContentCalendarPage";
import { PerformanceAnalyticsPage } from "@/components/pages/PerformanceAnalyticsPage";
import { AiChatPage } from "@/components/pages/AiChatPage";
import { MemoryInsightsPage } from "@/components/pages/MemoryInsightsPage";

export default function HomePage() {
  const { activePage } = useMarketingMemory();

  return (
    <AppShell>
      {activePage === "overview" && <OverviewPage />}
      {activePage === "brand" && <BrandProfilePage />}
      {activePage === "library" && <ContentLibraryPage />}
      {activePage === "strategy" && <ContentStrategyPage />}
      {activePage === "social" && <SocialStudioPage />}
      {activePage === "linkedin" && <LinkedInPage />}
      {activePage === "calendar" && <ContentCalendarPage />}
      {activePage === "analytics" && <PerformanceAnalyticsPage />}
      {activePage === "chat" && <AiChatPage />}
      {activePage === "memory" && <MemoryInsightsPage />}
    </AppShell>
  );
}
