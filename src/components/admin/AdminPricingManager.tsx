import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { FaBox, FaHourglassHalf, FaDownload } from "react-icons/fa";
import { useServiceConfigs, useActiveProductCatalog } from "../../backendservice/hooks";
import { useAdminAuth } from "../../backendservice/hooks/useAdminAuth";
import type { ServiceConfig } from "../../backendservice/types/serviceConfig.types";
import { ServicePricingEditor } from "./ServicePricingEditor";
import { pdfApi } from "../../backendservice/api/pdfApi";
import "./AdminPricingManager.css";

import { SanicleanForm } from "../services/saniclean/SanicleanForm";
import { SanipodForm } from "../services/sanipod/SanipodForm";
import { SaniscrubForm } from "../services/saniscrub/SaniscrubForm";
import { FoamingDrainForm } from "../services/foamingDrain/FoamingDrainForm";
import { GreaseTrapForm } from "../services/greaseTrap/GreaseTrapForm";
import { MicrofiberMoppingForm } from "../services/microfiberMopping/MicrofiberMoppingForm";
import { RpmWindowsForm } from "../services/rpmWindows/RpmWindowsForm";
import { CarpetForm } from "../services/carpetCleaning/CarpetForm";
import { JanitorialForm } from "../services/purejanitorial/JanitorialForm";
import { StripWaxForm } from "../services/stripWax/StripWaxForm";
import { RefreshPowerScrubForm } from "../services/refreshPowerScrub/RefreshPowerScrubForm";
import { ElectrostaticSprayForm } from "../services/electrostaticSpray/ElectrostaticSprayForm";

type ViewMode = "list" | "service" | "products" | "editConfig";

// Legacy table-style export is kept in code (not removed) but hidden from the
// UI now that the plain-table "Download Pricing PDF" export is the real format.
const SHOW_LEGACY_PRICING_PDF_BUTTON = false;

export const AdminPricingManager: React.FC = () => {
  const { t } = useTranslation();
  const { configs, loading, error, updateConfig } = useServiceConfigs();
  const { user: adminUser } = useAdminAuth();
  const canManagePriceChanges = adminUser?.canManagePriceChanges !== false;
  const { catalog, loading: catalogLoading } = useActiveProductCatalog();

  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [selectedService, setSelectedService] = useState<ServiceConfig | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportingPdfNarrative, setExportingPdfNarrative] = useState(false);
  const [exportErrorNarrative, setExportErrorNarrative] = useState<string | null>(null);

  const handleExportPdf = async () => {
    setExportingPdf(true);
    setExportError(null);
    try {
      const blob = await pdfApi.exportPricingCatalogPdf(configs, catalog);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pricing-catalog-${new Date().toISOString().slice(0, 10)}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error("Export PDF failed:", err);
      if (err?.code === 'PUPPETEER_BUSY') {
        setExportError(t('adminPricing.manager.exportBusy'));
      } else {
        setExportError(t('adminPricing.manager.exportFailed'));
      }
      setTimeout(() => setExportError(null), 6000);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportPdfNarrative = async () => {
    setExportingPdfNarrative(true);
    setExportErrorNarrative(null);
    try {
      const blob = await pdfApi.exportPricingCatalogPdfNarrative(configs, catalog);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pricing-catalog-example-${new Date().toISOString().slice(0, 10)}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error("Export example-format PDF failed:", err);
      if (err?.code === 'PUPPETEER_BUSY') {
        setExportErrorNarrative(t('adminPricing.manager.exportBusy'));
      } else {
        setExportErrorNarrative(t('adminPricing.manager.exportFailed'));
      }
      setTimeout(() => setExportErrorNarrative(null), 6000);
    } finally {
      setExportingPdfNarrative(false);
    }
  };


  const handleViewService = (config: ServiceConfig) => {
    setSelectedService(config);
    setViewMode("service");
  };

  const handleEditConfig = (config: ServiceConfig) => {
    setSelectedService(config);
    setViewMode("editConfig");
  };

  const handleSaveConfig = async (editedConfig: Record<string, any>) => {
    if (!selectedService?._id) return;

    const result = await updateConfig(selectedService._id, {
      config: editedConfig,
    });

    if (result.success) {
      setSuccessMessage(t('adminPricing.manager.configSaved'));
      setTimeout(() => {
        setSuccessMessage(null);
        setViewMode("list");
      }, 2000);
    }
  };

  const handleCancelEdit = () => {
    setViewMode("list");
    setSelectedService(null);
  };

  const renderServiceForm = (config: ServiceConfig) => {
    const serviceId = config.serviceId;
    const initialData = config.defaultFormState || {};

    const serviceComponents: Record<string, React.ReactElement> = {
      saniclean: <SanicleanForm initialData={initialData} />,
      sanipod: <SanipodForm initialData={initialData} />,
      saniscrub: <SaniscrubForm initialData={initialData} />,
      foamingDrain: <FoamingDrainForm initialData={initialData} />,
      greaseTrap: <GreaseTrapForm initialData={initialData} />,
      microfiberMopping: <MicrofiberMoppingForm initialData={initialData} />,
      rpmWindows: <RpmWindowsForm initialData={initialData} />,
      carpetCleaning: <CarpetForm initialData={initialData} />,
      pureJanitorial: <JanitorialForm initialData={initialData} />,
      stripWax: <StripWaxForm initialData={initialData} />,
      refreshPowerScrub: <RefreshPowerScrubForm initialData={initialData} />,
      electrostaticSpray: <ElectrostaticSprayForm initialData={initialData} />,
    };

    return serviceComponents[serviceId] || (
      <div className="apm-no-form" style={styles.noForm}>{t('adminPricing.manager.noForm')}</div>
    );
  };

  if (loading || catalogLoading) {
    return <div className="apm-loading" style={styles.loading}>{t('adminPricing.manager.loading')}</div>;
  }

  if (viewMode === "list") {
    return (
      <div className="apm-container" style={styles.container}>
        <div className="apm-header" style={styles.header}>
          <h2 className="apm-title" style={styles.title}>{t('adminPricing.manager.title')}</h2>
          <p className="apm-subtitle" style={styles.subtitle}>{t('adminPricing.manager.subtitle')}</p>
        </div>

        {error && <div className="apm-error" style={styles.error}>{error}</div>}
        {successMessage && <div className="apm-success" style={styles.success}>{successMessage}</div>}
        {exportError && <div className="apm-export-error" style={styles.exportError}>{exportError}</div>}
        {exportErrorNarrative && <div className="apm-export-error" style={styles.exportError}>{exportErrorNarrative}</div>}

        <div className="apm-top-actions" style={styles.topActions}>
          <button
            className="apm-view-button"
            style={styles.viewButton}
            onClick={() => setViewMode("products")}
          >
            <FaBox /> {t('adminPricing.manager.viewProductCatalog')}
          </button>
          {SHOW_LEGACY_PRICING_PDF_BUTTON && (
            <button
              className="apm-export-pdf-button"
              style={{ ...styles.exportPdfButton, opacity: exportingPdf ? 0.7 : 1 }}
              onClick={handleExportPdf}
              disabled={exportingPdf}
            >
              {exportingPdf ? <><FaHourglassHalf /> {t('adminPricing.manager.generating')}</> : <><FaDownload /> {t('adminPricing.manager.exportPricingPdf')}</>}
            </button>
          )}
          <button
            className="apm-export-pdf-button apm-export-pdf-button--narrative"
            style={{ ...styles.exportPdfButton, opacity: exportingPdfNarrative ? 0.7 : 1 }}
            onClick={handleExportPdfNarrative}
            disabled={exportingPdfNarrative}
          >
            {exportingPdfNarrative ? <><FaHourglassHalf /> {t('adminPricing.manager.generating')}</> : <><FaDownload /> {t('adminPricing.manager.exportPricingPdfNarrative')}</>}
          </button>
        </div>

        <div className="apm-grid" style={styles.grid}>
          {configs.map((config) => (
            <div key={config._id} className="apm-service-card" style={styles.serviceCard}>
              <div className="apm-card-header" style={styles.cardHeader}>
                <h3 className="apm-card-title" style={styles.cardTitle}>{config.label}</h3>
                {config.isActive && <span className="apm-active-badge" style={styles.activeBadge}>{t('adminPricing.manager.active')}</span>}
              </div>

              <p className="apm-card-description" style={styles.cardDescription}>{config.description}</p>

              <div className="apm-card-meta" style={styles.cardMeta}>
                <span className="apm-meta-item" style={styles.metaItem}>{t('adminPricing.manager.version', { version: config.version })}</span>
                <span className="apm-meta-item" style={styles.metaItem}>{t('adminPricing.manager.id', { id: config.serviceId })}</span>
              </div>

              <div className="apm-card-actions" style={styles.cardActions}>
                <button
                  className="apm-view-form-button"
                  style={styles.viewFormButton}
                  onClick={() => handleViewService(config)}
                >
                  {t('adminPricing.manager.viewPricingForm')}
                </button>
                {canManagePriceChanges && (
                  <button
                    className="apm-edit-config-button"
                    style={styles.editConfigButton}
                    onClick={() => handleEditConfig(config)}
                  >
                    {t('adminPricing.manager.editConfig')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (viewMode === "service" && selectedService) {
    return (
      <div className="apm-container" style={styles.container}>
        <div className="apm-header" style={styles.header}>
          <div>
            <button className="apm-back-button" style={styles.backButton} onClick={() => setViewMode("list")}>
              ← {t('adminPricing.manager.backToServices')}
            </button>
            <h2 className="apm-title" style={styles.title}>{selectedService.label}</h2>
            <p className="apm-subtitle" style={styles.subtitle}>{selectedService.description}</p>
          </div>
          {canManagePriceChanges && (
            <button
              className="apm-edit-config-button"
              style={styles.editConfigButton}
              onClick={() => handleEditConfig(selectedService)}
            >
              {t('adminPricing.manager.editConfiguration')}
            </button>
          )}
        </div>

        <div className="apm-form-container" style={styles.formContainer}>
          <div className="apm-form-wrapper" style={styles.formWrapper}>
            {renderServiceForm(selectedService)}
          </div>

          <div className="apm-config-panel" style={styles.configPanel}>
            <h3 className="apm-panel-title" style={styles.panelTitle}>{t('adminPricing.manager.currentConfiguration')}</h3>
            <div className="apm-config-info" style={styles.configInfo}>
              <div className="apm-info-row" style={styles.infoRow}>
                <span className="apm-info-label" style={styles.infoLabel}>{t('adminPricing.manager.versionLabel')}</span>
                <span className="apm-info-value" style={styles.infoValue}>{selectedService.version}</span>
              </div>
              <div className="apm-info-row" style={styles.infoRow}>
                <span className="apm-info-label" style={styles.infoLabel}>{t('adminPricing.manager.serviceIdLabel')}</span>
                <code className="apm-code" style={styles.code}>{selectedService.serviceId}</code>
              </div>
              <div className="apm-info-row" style={styles.infoRow}>
                <span className="apm-info-label" style={styles.infoLabel}>{t('adminPricing.manager.statusLabel')}</span>
                <span className={selectedService.isActive ? "apm-status-active" : "apm-status-inactive"} style={selectedService.isActive ? styles.statusActive : styles.statusInactive}>
                  {selectedService.isActive ? t('adminPricing.manager.active') : t('adminPricing.manager.inactive')}
                </span>
              </div>
            </div>

            <h4 className="apm-section-title" style={styles.sectionTitle}>{t('adminPricing.manager.configurationJson')}</h4>
            <pre className="apm-code-block" style={styles.codeBlock}>
              {JSON.stringify(selectedService.config, null, 2)}
            </pre>
          </div>
        </div>
      </div>
    );
  }

  if (viewMode === "editConfig" && selectedService) {
    return (
      <ServicePricingEditor
        config={selectedService}
        onSave={handleSaveConfig}
        onCancel={handleCancelEdit}
      />
    );
  }

  if (viewMode === "products" && catalog) {
    return (
      <div className="apm-container" style={styles.container}>
        <div className="apm-header" style={styles.header}>
          <div>
            <button className="apm-back-button" style={styles.backButton} onClick={() => setViewMode("list")}>
              ← {t('adminPricing.manager.backToServices')}
            </button>
            <h2 className="apm-title" style={styles.title}>{t('adminPricing.manager.productCatalog')}</h2>
            <p className="apm-subtitle" style={styles.subtitle}>
              {t('adminPricing.manager.catalogMeta', { version: catalog.version, currency: catalog.currency })}
            </p>
          </div>
          {SHOW_LEGACY_PRICING_PDF_BUTTON && (
            <button
              className="apm-export-pdf-button"
              style={{ ...styles.exportPdfButton, opacity: exportingPdf ? 0.7 : 1 }}
              onClick={handleExportPdf}
              disabled={exportingPdf}
            >
              {exportingPdf ? <><FaHourglassHalf /> {t('adminPricing.manager.generating')}</> : <><FaDownload /> {t('adminPricing.manager.exportPricingPdf')}</>}
            </button>
          )}
          <button
            className="apm-export-pdf-button apm-export-pdf-button--narrative"
            style={{ ...styles.exportPdfButton, opacity: exportingPdfNarrative ? 0.7 : 1 }}
            onClick={handleExportPdfNarrative}
            disabled={exportingPdfNarrative}
          >
            {exportingPdfNarrative ? <><FaHourglassHalf /> {t('adminPricing.manager.generating')}</> : <><FaDownload /> {t('adminPricing.manager.exportPricingPdfNarrative')}</>}
          </button>
        </div>

        <div className="apm-product-grid" style={styles.productGrid}>
          {catalog.families.map((family) => (
            <div key={family.key} className="apm-family-section" style={styles.familySection}>
              <h3 className="apm-family-title" style={styles.familyTitle}>
                {t('adminPricing.manager.familyTitle', { label: family.label, count: family.products.length })}
              </h3>

              <div className="apm-table-wrapper" style={styles.tableWrapper}>
                <table className="apm-table" style={styles.table}>
                  <thead>
                    <tr className="apm-table-header-row" style={styles.tableHeaderRow}>
                      <th className="apm-th" style={styles.th}>{t('adminPricing.manager.thProduct')}</th>
                      <th className="apm-th" style={styles.th}>{t('adminPricing.manager.thPrice')}</th>
                      <th className="apm-th" style={styles.th}>{t('adminPricing.manager.thUom')}</th>
                      <th className="apm-th" style={styles.th}>{t('adminPricing.manager.thWarranty')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {family.products.map((product) => (
                      <tr key={product.key} className="apm-table-row" style={styles.tableRow}>
                        <td className="apm-td" style={styles.td}>{product.name}</td>
                        <td className="apm-td" style={styles.td}>
                          {product.basePrice
                            ? `$${product.basePrice.amount}`
                            : "—"}
                        </td>
                        <td className="apm-td" style={styles.td}>{product.basePrice?.uom || "—"}</td>
                        <td className="apm-td" style={styles.td}>
                          {product.warrantyPricePerUnit
                            ? `$${product.warrantyPricePerUnit.amount}/${product.warrantyPricePerUnit.billingPeriod}`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: "24px",
    maxWidth: "1600px",
    margin: "0 auto",
    backgroundColor: "#f9fafb",
    minHeight: "100vh",
  },
  header: {
    marginBottom: "24px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  title: {
    fontSize: "28px",
    fontWeight: "700",
    color: "#111",
    marginBottom: "4px",
  },
  subtitle: {
    fontSize: "14px",
    color: "#666",
    margin: 0,
  },
  loading: {
    textAlign: "center",
    padding: "60px 20px",
    fontSize: "16px",
    color: "#666",
  },
  error: {
    padding: "12px 16px",
    backgroundColor: "#fef2f2",
    color: "#dc2626",
    borderRadius: "8px",
    marginBottom: "16px",
  },
  success: {
    padding: "12px 16px",
    backgroundColor: "#f0fdf4",
    color: "#15803d",
    borderRadius: "8px",
    marginBottom: "16px",
  },
  exportError: {
    padding: "12px 16px",
    backgroundColor: "#fef2f2",
    color: "#b91c1c",
    border: "1px solid #fca5a5",
    borderRadius: "8px",
    marginBottom: "16px",
    fontWeight: 500,
  },
  topActions: {
    marginBottom: "24px",
    display: "flex",
    gap: "12px",
    alignItems: "center",
  },
  exportPdfButton: {
    padding: "10px 20px",
    backgroundColor: "#8B1A1A",
    color: "white",
    border: "none",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: "600",
    cursor: "pointer",
  },
  viewButton: {
    padding: "10px 20px",
    backgroundColor: "#c00000",
    color: "white",
    border: "none",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: "500",
    cursor: "pointer",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(350px, 1fr))",
    gap: "20px",
  },
  serviceCard: {
    padding: "24px",
    backgroundColor: "white",
    borderRadius: "12px",
    border: "1px solid #e5e7eb",
    boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
  },
  cardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "12px",
  },
  cardTitle: {
    fontSize: "18px",
    fontWeight: "600",
    color: "#111",
    margin: 0,
  },
  activeBadge: {
    padding: "4px 10px",
    backgroundColor: "#10b981",
    color: "white",
    borderRadius: "6px",
    fontSize: "12px",
    fontWeight: "600",
  },
  cardDescription: {
    fontSize: "14px",
    color: "#666",
    marginBottom: "16px",
    lineHeight: "1.5",
  },
  cardMeta: {
    display: "flex",
    gap: "16px",
    marginBottom: "16px",
    fontSize: "13px",
    color: "#888",
  },
  metaItem: {},
  cardActions: {
    display: "flex",
    gap: "8px",
  },
  viewFormButton: {
    flex: 1,
    padding: "10px",
    backgroundColor: "#2563eb",
    color: "white",
    border: "none",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: "500",
    cursor: "pointer",
  },
  editConfigButton: {
    flex: 1,
    padding: "10px",
    backgroundColor: "#64748b",
    color: "white",
    border: "none",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: "500",
    cursor: "pointer",
  },
  backButton: {
    padding: "8px 16px",
    backgroundColor: "#f3f4f6",
    border: "none",
    borderRadius: "6px",
    fontSize: "14px",
    cursor: "pointer",
    marginBottom: "12px",
  },
  formContainer: {
    display: "grid",
    gridTemplateColumns: "1fr 400px",
    gap: "24px",
  },
  formWrapper: {
    backgroundColor: "white",
    borderRadius: "12px",
    padding: "24px",
    border: "1px solid #e5e7eb",
  },
  configPanel: {
    backgroundColor: "white",
    borderRadius: "12px",
    padding: "24px",
    border: "1px solid #e5e7eb",
    maxHeight: "calc(100vh - 200px)",
    overflowY: "auto",
  },
  panelTitle: {
    fontSize: "18px",
    fontWeight: "600",
    marginBottom: "16px",
    color: "#111",
  },
  configInfo: {
    marginBottom: "24px",
  },
  infoRow: {
    display: "flex",
    justifyContent: "space-between",
    padding: "8px 0",
    borderBottom: "1px solid #f0f0f0",
  },
  infoLabel: {
    fontSize: "13px",
    color: "#666",
    fontWeight: "500",
  },
  infoValue: {
    fontSize: "13px",
    color: "#111",
  },
  code: {
    backgroundColor: "#f0f0f0",
    padding: "2px 6px",
    borderRadius: "4px",
    fontSize: "12px",
    fontFamily: "monospace",
  },
  statusActive: {
    color: "#10b981",
    fontWeight: "600",
  },
  statusInactive: {
    color: "#ef4444",
    fontWeight: "600",
  },
  sectionTitle: {
    fontSize: "14px",
    fontWeight: "600",
    marginTop: "20px",
    marginBottom: "12px",
    color: "#111",
  },
  codeBlock: {
    backgroundColor: "#1f2937",
    color: "#f9fafb",
    padding: "16px",
    borderRadius: "8px",
    fontSize: "12px",
    lineHeight: "1.6",
    overflow: "auto",
    maxHeight: "400px",
  },
  editorContainer: {
    backgroundColor: "white",
    borderRadius: "12px",
    padding: "24px",
    border: "1px solid #e5e7eb",
  },
  editorInfo: {
    padding: "12px 16px",
    backgroundColor: "#fef3c7",
    borderRadius: "8px",
    marginBottom: "16px",
  },
  infoText: {
    fontSize: "14px",
    color: "#92400e",
    margin: 0,
  },
  jsonEditor: {
    width: "100%",
    padding: "16px",
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    fontSize: "13px",
    fontFamily: "monospace",
    lineHeight: "1.6",
    resize: "vertical",
    outline: "none",
  },
  editorActions: {
    display: "flex",
    gap: "12px",
    justifyContent: "flex-end",
    marginTop: "16px",
  },
  cancelButton: {
    padding: "10px 20px",
    border: "1px solid #d1d5db",
    backgroundColor: "white",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: "500",
    cursor: "pointer",
  },
  saveButton: {
    padding: "10px 24px",
    backgroundColor: "#10b981",
    color: "white",
    border: "none",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: "500",
    cursor: "pointer",
  },
  noForm: {
    padding: "40px",
    textAlign: "center",
    color: "#666",
  },
  productGrid: {
    display: "flex",
    flexDirection: "column",
    gap: "32px",
  },
  familySection: {
    backgroundColor: "white",
    borderRadius: "12px",
    padding: "24px",
    border: "1px solid #e5e7eb",
  },
  familyTitle: {
    fontSize: "20px",
    fontWeight: "600",
    marginBottom: "16px",
    color: "#111",
  },
  tableWrapper: {
    overflowX: "auto",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
  },
  tableHeaderRow: {
    backgroundColor: "#f9fafb",
  },
  th: {
    padding: "12px",
    textAlign: "left",
    fontSize: "13px",
    fontWeight: "600",
    color: "#111",
    borderBottom: "2px solid #e5e7eb",
  },
  tableRow: {
    borderBottom: "1px solid #f0f0f0",
  },
  td: {
    padding: "12px",
    fontSize: "14px",
    color: "#333",
  },
};
