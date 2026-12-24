import { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { createAnalyticsHubApi, type AnalyticsModuleInfo, type AnalyticsReport } from "@manacommunityapp/api-sdk";
import {
  AnalyticsHubIndexView,
  AnalyticsReportPageView,
  isoLocalDate,
  lastAnalyticsDays,
} from "@manacommunityapp/ui-kit";
import { api } from "./lib/api";
import { resolveCommunityAdminLink } from "./lib/analyticsLinks";

const analyticsApi = createAnalyticsHubApi(api);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export default function AnalyticsPage() {
  const { module: moduleKey, page: pageKey } = useParams();
  const [search, setSearch] = useSearchParams();
  const navigate = useNavigate();

  const [modules, setModules] = useState<AnalyticsModuleInfo[] | null>(null);
  const [modulesLoading, setModulesLoading] = useState(true);
  const [modulesError, setModulesError] = useState("");

  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState("");

  const loadModules = useCallback(async () => {
    setModulesLoading(true);
    setModulesError("");
    try {
      const list = await analyticsApi.getModules();
      setModules(list.filter((item) => item.scope === "COMMUNITY"));
    } catch (cause) {
      setModulesError(cause instanceof Error ? cause.message : "The list of analytics could not be loaded.");
    } finally {
      setModulesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadModules();
  }, [loadModules]);

  const defaults = lastAnalyticsDays(30);
  const from = ISO_DATE.test(search.get("from") ?? "") ? search.get("from")! : defaults.from;
  const to = ISO_DATE.test(search.get("to") ?? "") ? search.get("to")! : defaults.to;
  const setPeriod = (period: { from: string; to: string }) => setSearch(period, { replace: true });

  const activeModule = moduleKey ? modules?.find((candidate) => candidate.key === moduleKey) : undefined;
  const activePage = pageKey ? activeModule?.pages.find((candidate) => candidate.key === pageKey) : undefined;

  const loadReport = useCallback(async () => {
    if (!activeModule || !activePage || from > to) return;
    setReportLoading(true);
    setReportError("");
    try {
      setReport(await analyticsApi.getReport(activeModule.key, activePage.key, { from, to }));
    } catch (cause) {
      setReportError(cause instanceof Error ? cause.message : "These figures could not be loaded.");
    } finally {
      setReportLoading(false);
    }
  }, [activeModule, activePage, from, to]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  if (!moduleKey) {
    return (
      <AnalyticsHubIndexView
        modules={modules}
        loading={modulesLoading}
        error={modulesError}
        onRetry={() => void loadModules()}
        onOpenModule={(key) => navigate(`/analytics/${encodeURIComponent(key)}`)}
      />
    );
  }

  if (modulesLoading) {
    return (
      <AnalyticsHubIndexView
        modules={null}
        loading
        onOpenModule={(key) => navigate(`/analytics/${encodeURIComponent(key)}`)}
      />
    );
  }

  if (modulesError) {
    return (
      <AnalyticsHubIndexView
        modules={null}
        error={modulesError}
        onRetry={() => void loadModules()}
        onOpenModule={(key) => navigate(`/analytics/${encodeURIComponent(key)}`)}
      />
    );
  }

  if (!activeModule) {
    return (
      <AnalyticsHubIndexView
        modules={[]}
        emptyMessage="These analytics are not available for your role in this community."
        onOpenModule={(key) => navigate(`/analytics/${encodeURIComponent(key)}`)}
      />
    );
  }

  if (!activePage) {
    if (activeModule.pages.length === 0) {
      return (
        <AnalyticsHubIndexView
          modules={[]}
          emptyMessage="This analytics module has no pages configured."
          onOpenModule={(key) => navigate(`/analytics/${encodeURIComponent(key)}`)}
        />
      );
    }
    const query = search.toString();
    return (
      <Navigate
        to={{
          pathname: `/analytics/${encodeURIComponent(activeModule.key)}/${encodeURIComponent(activeModule.pages[0].key)}`,
          search: query ? `?${query}` : "",
        }}
        replace
      />
    );
  }

  return (
    <AnalyticsReportPageView
      module={activeModule}
      page={activePage}
      from={from}
      to={to}
      maxDate={isoLocalDate(new Date())}
      report={report}
      loading={reportLoading && !report}
      fetching={reportLoading}
      error={reportError}
      onBack={() => navigate("/analytics")}
      onSelectPage={(nextPage) => {
        const query = search.toString();
        navigate({
          pathname: `/analytics/${encodeURIComponent(activeModule.key)}/${encodeURIComponent(nextPage)}`,
          search: query ? `?${query}` : "",
        });
      }}
      onChangePeriod={setPeriod}
      onRefresh={() => void loadReport()}
      resolveLink={resolveCommunityAdminLink}
      onNavigateLink={(href) => navigate(href)}
    />
  );
}
