import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAdminAuth } from "../../backendservice/hooks";
import { PricingTablesView } from "./PricingTablesView";
import { ServiceConfigManager } from "./ServiceConfigManager";
import { ProductCatalogManager } from "./ProductCatalogManager";
import { PricingBackupManager } from "./PricingBackupManager";
import { ApprovalTaskSettings } from "./ApprovalTaskSettings";
import { CommissionsTab } from "./commissions";
import { QuotaTab } from "./quota";
import { RouteStarCustomersTab } from "./routestar/RouteStarCustomersTab";
import { BiginAuditTab } from "./bigin/BiginAuditTab";
import { BiginCompaniesTab } from "./bigin/BiginCompaniesTab";
import { CompanyMappingTab } from "./company-mapping/CompanyMappingTab";
import { MapDistanceUpdateTab } from "./map-distance/MapDistanceUpdateTab";
import { InsideSalesCheckTab } from "./inside-sales/InsideSalesCheckTab";
import { AccountTypeDetectorTab } from "./account-type/AccountTypeDetectorTab";
import { PayrollTab } from "./payroll/PayrollTab";
import { LocationFarTotalsTab } from "./location-far/LocationFarTotalsTab";
import { SyncHistoryTab } from "./sync-history/SyncHistoryTab";
import { StoredLocationsTab } from "./stored-locations/StoredLocationsTab";
import { pdfApi } from "../../backendservice/api/pdfApi";
import { MdAttachMoney, MdSettings, MdInventory, MdBackup, MdWorkspaces, MdCalculate, MdTrendingUp, MdPeople, MdHistory, MdBusiness, MdLink, MdRefresh, MdVerifiedUser, MdCategory, MdPayment } from "react-icons/md";
import type { IconType } from "react-icons";
import { FaHourglassHalf, FaDownload } from "react-icons/fa";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronLeft, faChevronRight } from "@fortawesome/free-solid-svg-icons";
import "./AdminDashboard.css";

type TabType = "pricing" | "services" | "products" | "backup" | "workflow" | "commissions" | "quota" | "customers" | "audit" | "bigin-companies" | "company-mapping" | "map-distance-update" | "inside-sales" | "account-type-detector" | "payroll" | "payroll-agreements" | "location-far" | "sync-history" | "stored-locations";

// Legacy table-style export is kept in code (not removed) but hidden from the
// UI now that the plain-table "Download Pricing PDF" export is the real format.
const SHOW_LEGACY_PRICING_PDF_BUTTON = false;

const TABS: { key: TabType; Icon: IconType; labelKey: string }[] = [
  { key: "pricing", Icon: MdAttachMoney, labelKey: "adminDashboard.tabs.pricing" },
  { key: "services", Icon: MdSettings, labelKey: "adminDashboard.tabs.services" },
  { key: "products", Icon: MdInventory, labelKey: "adminDashboard.tabs.products" },
  { key: "backup", Icon: MdBackup, labelKey: "adminDashboard.tabs.backup" },
  { key: "workflow", Icon: MdWorkspaces, labelKey: "adminDashboard.tabs.workflow" },
  { key: "commissions", Icon: MdCalculate, labelKey: "adminDashboard.tabs.commissions" },
  { key: "quota", Icon: MdTrendingUp, labelKey: "adminDashboard.tabs.quota" },
  { key: "customers", Icon: MdPeople, labelKey: "adminDashboard.tabs.customers" },
  { key: "audit", Icon: MdHistory, labelKey: "adminDashboard.tabs.audit" },
  { key: "bigin-companies", Icon: MdBusiness, labelKey: "adminDashboard.tabs.biginCompanies" },
  { key: "company-mapping", Icon: MdLink, labelKey: "adminDashboard.tabs.companyMapping" },
  { key: "map-distance-update", Icon: MdRefresh, labelKey: "adminDashboard.tabs.mapDistanceUpdate" },
  { key: "inside-sales", Icon: MdVerifiedUser, labelKey: "adminDashboard.tabs.insideSales" },
  { key: "account-type-detector", Icon: MdCategory, labelKey: "adminDashboard.tabs.accountType" },
  { key: "location-far", Icon: MdTrendingUp, labelKey: "adminDashboard.tabs.locationFar" },
  { key: "sync-history", Icon: MdHistory, labelKey: "adminDashboard.tabs.syncHistory" },
  { key: "stored-locations", Icon: MdBusiness, labelKey: "adminDashboard.tabs.storedLocations" },
];

interface AdminDashboardProps {
  isEmbedded?: boolean;
  parentPath?: string;
  initialSubtab?: string;
  modalType?: string;
  itemId?: string;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  isEmbedded = false,
  parentPath,
  initialSubtab,
  modalType: propModalType,
  itemId: propItemId
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { subtab, modalType, itemId } = useParams<{ subtab: string; modalType: string; itemId: string }>();
  const { user, isAuthenticated, logout } = useAdminAuth();

  const currentSubtab = isEmbedded ? initialSubtab : subtab;
  const currentModalType = isEmbedded ? propModalType : modalType;
  const currentItemId = isEmbedded ? propItemId : itemId;

  const getActiveTabFromUrl = (): TabType => {
    const path = window.location.pathname;

    if (isEmbedded) {
      if (path.includes('/admin-panel/') && (path.includes('/services') || path.includes('/services/'))) {
        return "services";
      }
      if (path.includes('/admin-panel/') && (path.includes('/products') || path.includes('/products/'))) {
        return "products";
      }
      if (path.includes('/admin-panel/') && (path.includes('/backup') || path.includes('/backup/'))) {
        return "backup";
      }
      if (path.includes('/admin-panel/') && (path.includes('/workflow') || path.includes('/workflow/'))) {
        return "workflow";
      }
      if (path.includes('/admin-panel/') && (path.includes('/commissions') || path.includes('/commissions/'))) {
        return "commissions";
      }
      if (path.includes('/admin-panel/') && (path.includes('/quota') || path.includes('/quota/'))) {
        return "quota";
      }
      if (path.includes('/admin-panel/') && (path.includes('/customers') || path.includes('/customers/'))) {
        return "customers";
      }
      if (path.includes('/admin-panel/') && (path.includes('/audit') || path.includes('/audit/'))) {
        return "audit";
      }
      if (path.includes('/admin-panel/') && (path.includes('/bigin-companies') || path.includes('/bigin-companies/'))) {
        return "bigin-companies";
      }
      if (path.includes('/admin-panel/') && (path.includes('/company-mapping') || path.includes('/company-mapping/'))) {
        return "company-mapping";
      }
      if (path.includes('/admin-panel/') && (path.includes('/map-distance-update') || path.includes('/map-distance-update/'))) {
        return "map-distance-update";
      }
      if (path.includes('/admin-panel/') && (path.includes('/inside-sales') || path.includes('/inside-sales/'))) {
        return "inside-sales";
      }
      if (path.includes('/admin-panel/') && (path.includes('/account-type-detector') || path.includes('/account-type-detector/'))) {
        return "account-type-detector";
      }
      if (path.includes('/admin-panel/') && (path.includes('/payroll-agreements') || path.includes('/payroll-agreements/'))) {
        return "payroll-agreements";
      }
      if (path.includes('/admin-panel/') && (path.includes('/payroll') || path.includes('/payroll/'))) {
        return "payroll";
      }
      if (path.includes('/admin-panel/') && (path.includes('/location-far') || path.includes('/location-far/'))) {
        return "location-far";
      }
      if (path.includes('/admin-panel/') && (path.includes('/sync-history') || path.includes('/sync-history/'))) {
        return "sync-history";
      }
      if (path.includes('/admin-panel/') && (path.includes('/stored-locations') || path.includes('/stored-locations/'))) {
        return "stored-locations";
      }

      if (!currentSubtab) return "pricing";
      const validTabs: TabType[] = ["pricing", "services", "products", "backup", "workflow", "commissions", "quota", "customers", "audit", "bigin-companies", "company-mapping", "map-distance-update", "inside-sales", "account-type-detector", "payroll", "payroll-agreements", "location-far", "sync-history", "stored-locations"];
      return validTabs.includes(currentSubtab as TabType) ? (currentSubtab as TabType) : "pricing";
    }

    if (path.includes('/pricing-tables/services')) {
      return "services";
    }
    if (path.includes('/pricing-tables/products')) {
      return "products";
    }
    if (path.includes('/pricing-tables/backup')) {
      return "backup";
    }
    if (path.includes('/pricing-tables/workflow')) {
      return "workflow";
    }
    if (path.includes('/pricing-tables/commissions')) {
      return "commissions";
    }
    if (path.includes('/pricing-tables/quota')) {
      return "quota";
    }
    if (path.includes('/pricing-tables/customers')) {
      return "customers";
    }
    if (path.includes('/pricing-tables/audit')) {
      return "audit";
    }
    if (path.includes('/pricing-tables/bigin-companies')) {
      return "bigin-companies";
    }
    if (path.includes('/pricing-tables/company-mapping')) {
      return "company-mapping";
    }
    if (path.includes('/pricing-tables/map-distance-update')) {
      return "map-distance-update";
    }
    if (path.includes('/pricing-tables/inside-sales')) {
      return "inside-sales";
    }
    if (path.includes('/pricing-tables/account-type-detector')) {
      return "account-type-detector";
    }
    if (path.includes('/pricing-tables/payroll-agreements')) {
      return "payroll-agreements";
    }
    if (path.includes('/pricing-tables/payroll')) {
      return "payroll";
    }
    if (path.includes('/pricing-tables/location-far')) {
      return "location-far";
    }

    if (!currentSubtab) return "pricing";
    const validTabs: TabType[] = ["pricing", "services", "products", "backup", "workflow", "commissions", "quota", "customers", "audit", "bigin-companies", "company-mapping", "map-distance-update", "inside-sales", "account-type-detector", "payroll", "payroll-agreements", "location-far", "sync-history", "stored-locations"];
    return validTabs.includes(currentSubtab as TabType) ? (currentSubtab as TabType) : "pricing";
  };

  const [activeTab, setActiveTab] = useState<TabType>(getActiveTabFromUrl());
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingPdfNarrative, setExportingPdfNarrative] = useState(false);

  const navScrollRef = useRef<HTMLDivElement>(null);
  const [navScroll, setNavScroll] = useState({ left: false, right: false });

  const updateNavScroll = useCallback(() => {
    const el = navScrollRef.current;
    if (!el) return;
    const canLeft = el.scrollLeft > 4;
    const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setNavScroll(prev => (prev.left === canLeft && prev.right === canRight ? prev : { left: canLeft, right: canRight }));
  }, []);

  useEffect(() => {
    updateNavScroll();
    window.addEventListener("resize", updateNavScroll);
    return () => window.removeEventListener("resize", updateNavScroll);
  }, [updateNavScroll, activeTab]);

  useEffect(() => {
    const el = navScrollRef.current;
    if (!el) return;
    const activeBtn = el.querySelector<HTMLElement>('[data-tab-active="true"]');
    if (!activeBtn) return;
    const containerRect = el.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    const delta = (btnRect.left - containerRect.left) - (el.clientWidth - btnRect.width) / 2;
    el.scrollTo({ left: el.scrollLeft + delta, behavior: "smooth" });
  }, [activeTab]);

  const scrollNav = useCallback((direction: number) => {
    const el = navScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 320, behavior: "smooth" });
  }, []);

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const blob = await pdfApi.exportPricingCatalogFromDb();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pricing-catalog-${new Date().toISOString().slice(0, 10)}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Export PDF failed:", err);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportPdfNarrative = async () => {
    setExportingPdfNarrative(true);
    try {
      const blob = await pdfApi.exportPricingCatalogFromDbNarrative();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pricing-catalog-example-${new Date().toISOString().slice(0, 10)}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Export example-format PDF failed:", err);
    } finally {
      setExportingPdfNarrative(false);
    }
  };

  useEffect(() => {
    const urlTab = getActiveTabFromUrl();
    if (urlTab !== activeTab) {
      setActiveTab(urlTab);
    }
  }, [currentSubtab, isEmbedded, location.pathname]);

  const handleTabChange = (newTab: TabType) => {
    setActiveTab(newTab);

    if (isEmbedded && parentPath) {
      navigate(`${parentPath}/${newTab}`, { replace: true });
    } else {
      navigate(`/pricing-tables/${newTab}`, { replace: true });
    }
  };

  useEffect(() => {
    if (!isAuthenticated) {
      navigate("/admin-login", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  if (!isAuthenticated || !user) {
    return null;
  }

  return (
    <div style={styles.container}>
      {!isEmbedded && (
        <div className="admin-dashboard-top-bar" style={styles.topBar}>
          <div className="admin-dashboard-top-bar-left" style={styles.topBarLeft}>
            <h1 className="admin-dashboard-logo" style={styles.logo}>{t("adminDashboard.header.logo")}</h1>
            <div style={styles.userInfo}>
              <span className="admin-dashboard-user-name" style={styles.userName}>{user.username}</span>
            </div>
          </div>
          <button className="admin-dashboard-logout-button" style={styles.logoutButton} onClick={logout}>
            {t("adminDashboard.header.logout")}
          </button>
        </div>
      )}

      <div className="admin-dashboard-navigation" style={styles.navigation}>
        <div className="apd-nav-scroll-wrap">
          <button
            type="button"
            className="apd-nav-arrow"
            onClick={() => scrollNav(-1)}
            disabled={!navScroll.left}
            aria-label="Scroll tabs left"
          >
            <FontAwesomeIcon icon={faChevronLeft} />
          </button>
          <div className="apd-nav-scroll" ref={navScrollRef} onScroll={updateNavScroll} style={styles.navTabs}>
          {TABS.map(({ key, Icon, labelKey }) => (
            <button
              key={key}
              className="admin-dashboard-nav-button"
              data-tab-active={activeTab === key}
              style={{
                ...styles.navButton,
                ...(activeTab === key ? styles.navButtonActive : {}),
              }}
              onClick={() => handleTabChange(key)}
            >
              <Icon size={20} style={{ marginRight: "8px" }} /> {t(labelKey)}
            </button>
          ))}
        </div>
          <button
            type="button"
            className="apd-nav-arrow"
            onClick={() => scrollNav(1)}
            disabled={!navScroll.right}
            aria-label="Scroll tabs right"
          >
            <FontAwesomeIcon icon={faChevronRight} />
          </button>
        </div>
        {SHOW_LEGACY_PRICING_PDF_BUTTON && (
          <button
            style={{ ...styles.exportPdfButton, opacity: exportingPdf ? 0.7 : 1 }}
            onClick={handleExportPdf}
            disabled={exportingPdf}
          >
            {exportingPdf ? <><FaHourglassHalf /> {t("adminDashboard.actions.generating")}</> : <><FaDownload /> {t("adminDashboard.actions.exportPricingPdf")}</>}
          </button>
        )}
        <button
          style={{ ...styles.exportPdfButton, opacity: exportingPdfNarrative ? 0.7 : 1 }}
          onClick={handleExportPdfNarrative}
          disabled={exportingPdfNarrative}
        >
          {exportingPdfNarrative ? <><FaHourglassHalf /> {t("adminDashboard.actions.generating")}</> : <><FaDownload /> {t("adminDashboard.actions.exportPricingPdfNarrative")}</>}
        </button>
      </div>

      <div style={styles.content}>
        {activeTab === "pricing" && <PricingTablesView />}
        {activeTab === "services" && (
          <ServiceConfigManager
            modalType={currentModalType}
            itemId={currentItemId}
            isEmbedded={isEmbedded}
            parentPath={parentPath}
          />
        )}
        {activeTab === "products" && (
          <ProductCatalogManager
            modalType={currentModalType}
            itemId={currentItemId}
            isEmbedded={isEmbedded}
            parentPath={parentPath}
          />
        )}
        {activeTab === "backup" && (
          <PricingBackupManager
            isEmbedded={isEmbedded}
            parentPath={parentPath ? `${parentPath}/backup` : '/pricing-tables/backup'}
          />
        )}
        {activeTab === "workflow" && <ApprovalTaskSettings />}
        {activeTab === "commissions" && <CommissionsTab />}
        {activeTab === "quota" && <QuotaTab />}
        {activeTab === "customers" && <RouteStarCustomersTab />}
        {activeTab === "audit" && <BiginAuditTab />}
        {activeTab === "bigin-companies" && <BiginCompaniesTab />}
        {activeTab === "company-mapping" && <CompanyMappingTab />}
        {activeTab === "map-distance-update" && <MapDistanceUpdateTab />}
        {activeTab === "inside-sales" && <InsideSalesCheckTab />}
        {activeTab === "account-type-detector" && <AccountTypeDetectorTab />}
        {activeTab === "payroll" && <PayrollTab />}
        {activeTab === "location-far" && <LocationFarTotalsTab />}
        {activeTab === "sync-history" && <SyncHistoryTab />}
        {activeTab === "stored-locations" && <StoredLocationsTab />}
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    minHeight: "100%",
    backgroundColor: "transparent",
    width: "100%",
    maxWidth: "100%",
    borderRadius:"20px",
    overflow: "hidden"
  },
  topBar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "16px 24px",
    backgroundColor: "white",
    borderBottom: "1px solid #e5e5e5",
    position: "sticky",
    top: 0,
    zIndex: 100,
  },
  topBarLeft: {
    display: "flex",
    alignItems: "center",
    gap: "24px",
  },
  logo: {
    fontSize: "20px",
    fontWeight: "700",
    color: "#111",
    margin: 0,
  },
  userInfo: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
  },
  userName: {
    fontSize: "14px",
    color: "#666",
  },
  logoutButton: {
    padding: "8px 16px",
    backgroundColor: "#fee2e2",
    color: "#dc2626",
    border: "none",
    borderRadius: "6px",
    fontSize: "14px",
    fontWeight: "500",
    cursor: "pointer",
    transition: "background-color 0.2s",
  },
  navigation: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "8px",
    padding: "16px 24px",
    backgroundColor: "white",
    borderBottom: "1px solid #e5e5e5",
  },
  navTabs: {
    display: "flex",
    gap: "8px",
    flexWrap: "nowrap" as const,
  },
  navButton: {
    padding: "10px 20px",
    border: "none",
    backgroundColor: "transparent",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: "500",
    cursor: "pointer",
    color: "#666",
    transition: "all 0.2s",
    whiteSpace: "nowrap",
    display: "flex",
    alignItems: "center",
  },
  navButtonActive: {
    backgroundColor: "#2563eb",
    color: "white",
  },
  exportPdfButton: {
    padding: "10px 18px",
    backgroundColor: "#8B1A1A",
    color: "white",
    border: "none",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: "600",
    cursor: "pointer",
    whiteSpace: "nowrap" as const,
    flexShrink: 0,
  },
  content: {
    padding: "0",
    width: "100%",
    maxWidth: "100%",
    boxSizing: "border-box",
  },
};
