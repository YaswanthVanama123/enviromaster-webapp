import { memo, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { FiEdit3 } from "react-icons/fi";
import {
  faFolder, faFolderOpen, faChevronDown, faChevronRight,
  faPlus, faCheckSquare, faSquare, faCloudUploadAlt,
  faTrash, faPencilAlt, faRedo, faFileAlt, faTasks,
  faUserPlus, faEdit, faCloudArrowUp,
  faCircleCheck, faHourglassHalf
} from "@fortawesome/free-solid-svg-icons";
import type { SavedFileGroup, SavedFileListItem } from "../../backendservice/api/pdfApi";
import { FileRow } from "./FileRow";
import AgreementTimelineBadge from "../AgreementTimelineBadge";
import { PushToProductionButton } from "../molecules";
import { formatTimeAgo } from "../../utils/timeAgo";
import "./AgreementRow.css";

function formatDeletionMeta(t: (key: string, opts?: Record<string, unknown>) => string, deletedBy?: string | null, deletedAt?: string | null) {
  const parts: string[] = [];
  if (deletedBy) parts.push(t("savedFiles.rows.deletedBy", { name: deletedBy }));
  if (deletedAt) {
    const timestamp = new Date(deletedAt);
    if (!Number.isNaN(timestamp.getTime())) {
      parts.push(t("savedFiles.rows.deletedOn", { date: timestamp.toLocaleString() }));
    }
  }
  return parts.length > 0 ? parts.join(" ") : null;
}

const getStatusConfig = (status: string) => {
  const EXISTING_STATUSES = [
    { value: 'draft', label: 'Draft', color: '#6b7280', canManuallySelect: false },
    { value: 'saved', label: 'Approved', color: '#059669', canManuallySelect: false },
    { value: 'uploaded', label: 'Uploaded', color: '#3b82f6', canManuallySelect: false },
    { value: 'processing', label: 'Processing', color: '#f59e0b', canManuallySelect: false },
    { value: 'completed', label: 'Completed', color: '#10b981', canManuallySelect: false },
    { value: 'failed', label: 'Failed', color: '#ef4444', canManuallySelect: false },
    { value: 'pending_approval', label: 'Pending Approval', color: '#f59e0b', canManuallySelect: true },
    { value: 'approved_salesman', label: 'Approved by Salesman', color: '#3b82f6', canManuallySelect: true },
    { value: 'approved_admin', label: 'Approved by Admin', color: '#10b981', canManuallySelect: true },
    { value: 'attached', label: 'Attached File', color: '#8b5cf6', canManuallySelect: false },
  ];

  return EXISTING_STATUSES.find(s => s.value === status) ||
         { value: status, label: status, color: '#6b7280', canManuallySelect: true };
};

function getCreatorAndEditor(agreement: SavedFileGroup) {
  const mainFile = agreement.files.find(f => f.fileType === 'main_pdf');
  const sortedByUpdate = [...agreement.files].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
  const latestEdit = sortedByUpdate[0];

  return {
    createdBy: mainFile?.createdBy || agreement.files[0]?.createdBy || agreement.createdBy || null,
    lastEditedBy: latestEdit?.updatedBy || latestEdit?.createdBy || agreement.updatedBy || agreement.createdBy || null,
    lastEditTime: latestEdit?.updatedAt || agreement.latestUpdate || null,
  };
}

interface AgreementRowProps {
  agreement: SavedFileGroup;
  isExpanded: boolean;
  selectionState: 'none' | 'partial' | 'all';
  selectedFiles: Record<string, boolean>;
  statusChangeLoading: Record<string, boolean>;
  fileWatermarkStates: Map<string, boolean>;
  isInAdminContext: boolean;
  isTrashView: boolean;
  onToggleExpand: (agreementId: string) => void;
  onToggleSelection: (agreementId: string) => void;
  onFileToggleSelection: (fileId: string) => void;
  onAddFile: (agreement: SavedFileGroup) => void;
  onEditAgreement: (agreement: SavedFileGroup) => void;
  onDelete: (type: 'file' | 'folder', id: string, title: string, fileType?: string) => void;
  onAgreementZohoUpload: (agreement: SavedFileGroup) => void;
  onAgreementTaskCreate: (agreement: SavedFileGroup) => void;
  onDateChange: (agreementId: string, newDate: string) => Promise<void>;
  onReadyForSignature?: (agreement: SavedFileGroup) => void;
  onView: (file: SavedFileListItem, watermark: boolean) => void;
  onDownload: (file: SavedFileListItem, watermark: boolean) => void;
  onEmail: (file: SavedFileListItem) => void;
  onZohoUpload: (file: SavedFileListItem) => void;
  onEdit: (file: SavedFileListItem) => void;
  onStatusChange: (file: SavedFileListItem, newStatus: string) => void;
  onWatermarkToggle: (fileId: string, checked: boolean) => void;
  onRestore: (type: 'file' | 'folder', id: string, title: string, fileType?: string) => void;
}

export const AgreementRow = memo((props: AgreementRowProps) => {
  const { t } = useTranslation();
  const {
    agreement,
    isExpanded,
    selectionState,
    selectedFiles,
    statusChangeLoading,
    fileWatermarkStates,
    isInAdminContext,
    isTrashView,
    onToggleExpand,
    onToggleSelection,
    onFileToggleSelection,
    onAddFile,
    onEditAgreement,
    onDelete,
    onAgreementZohoUpload,
    onAgreementTaskCreate,
    onDateChange,
    onReadyForSignature,
    onView,
    onDownload,
    onEmail,
    onZohoUpload,
    onEdit,
    onStatusChange,
    onWatermarkToggle,
    onRestore
  } = props;

  const uploadableFiles = agreement.files.filter(file =>
    file.hasPdf || file.fileType === 'version_log' || file.fileType === 'attached_pdf'
  );

  const agreementDeletionInfo = isTrashView ? formatDeletionMeta(t, agreement.deletedBy, agreement.deletedAt) : null;
  const hasActiveVersions = agreement.files.some(file =>
    file.fileType === 'version_pdf' && file.isDeleted !== true
  );
  const showAgreementLevelEdit = !isTrashView && !hasActiveVersions;

  const handleToggleExpand = useCallback(() => onToggleExpand(agreement.id), [agreement.id, onToggleExpand]);
  const handleToggleSelection = useCallback(() => onToggleSelection(agreement.id), [agreement.id, onToggleSelection]);
  const handleAddFile = useCallback(() => onAddFile(agreement), [agreement, onAddFile]);
  const handleEditAgreement = useCallback(() => onEditAgreement(agreement), [agreement, onEditAgreement]);
  const handleDelete = useCallback(() => onDelete('folder', agreement.id, agreement.agreementTitle), [agreement.id, agreement.agreementTitle, onDelete]);
  const handleZohoUpload = useCallback(() => onAgreementZohoUpload(agreement), [agreement, onAgreementZohoUpload]);
  const handleTaskCreate = useCallback(() => onAgreementTaskCreate(agreement), [agreement, onAgreementTaskCreate]);
  const handleDateChange = useCallback((newDate: string) => onDateChange(agreement.id, newDate), [agreement.id, onDateChange]);
  const handleReadyForSignature = useCallback(() => onReadyForSignature?.(agreement), [agreement, onReadyForSignature]);

  const signableFiles = agreement.files.filter(
    file => (file.fileType === 'version_pdf' || file.fileType === 'main_pdf') && file.isDeleted !== true
  );
  const signature = agreement.signature || null;
  const hasSignatureEnvelope = !!signature && signature.totalSigners > 0;
  const signatureComplete = signature?.status === 'completed';
  const canStartSignature =
    !isTrashView && !!onReadyForSignature && (signableFiles.length > 0 || hasSignatureEnvelope);

  const signatureButton = signatureComplete
    ? {
        background: '#16a34a',
        border: '1px solid #15803d',
        icon: <FontAwesomeIcon icon={faCircleCheck} style={{ fontSize: '10px' }} />,
        label: t("savedFiles.rows.signatureSigned"),
        title: t("savedFiles.rows.signatureSignedTitle", {
          signed: signature?.signedCount ?? 0,
          total: signature?.totalSigners ?? 0,
        }),
      }
    : hasSignatureEnvelope
      ? {
          background: '#d97706',
          border: '1px solid #b45309',
          icon: <FontAwesomeIcon icon={faHourglassHalf} style={{ fontSize: '10px' }} />,
          label: t("savedFiles.rows.signatureProgress", {
            signed: signature?.signedCount ?? 0,
            total: signature?.totalSigners ?? 0,
          }),
          title: t("savedFiles.rows.signatureProgressTitle"),
        }
      : {
          background: '#c00000',
          border: '1px solid #a00000',
          icon: <FiEdit3 style={{ fontSize: '10px' }} />,
          label: t("savedFiles.rows.readyForSignature"),
          title: t("savedFiles.rows.readyForSignatureTitle"),
        };

  const { createdBy, lastEditedBy, lastEditTime } = useMemo(() => getCreatorAndEditor(agreement), [agreement]);

  const formattedEditTime = useMemo(() => {
    if (!lastEditTime) return null;
    const date = new Date(lastEditTime);
    if (isNaN(date.getTime())) return null;
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  }, [lastEditTime]);

  return (
    <div className="agreement-card">
      <div
        className="agreement-header"
        style={{ borderBottom: isExpanded ? '1px solid #f0f0f0' : 'none' }}
      >
        <div className="agreement-main-content">
          <div style={{ marginRight: '12px' }} onClick={(e) => e.stopPropagation()}>
            <FontAwesomeIcon
              icon={selectionState === 'none' ? faSquare : faCheckSquare}
              style={{
                color: selectionState !== 'none' ? '#3b82f6' : '#d1d5db',
                cursor: 'pointer',
                fontSize: '16px'
              }}
              onClick={handleToggleSelection}
            />
          </div>

          <FontAwesomeIcon
            icon={isExpanded ? faChevronDown : faChevronRight}
            style={{
              color: '#6b7280',
              fontSize: '14px',
              marginRight: '8px'
            }}
            onClick={handleToggleExpand}
          />

          <FontAwesomeIcon
            icon={isExpanded ? faFolderOpen : faFolder}
            style={{
              color: '#f59e0b',
              fontSize: '18px',
              marginRight: '12px'
            }}
          />

          <div style={{ flex: 1, minWidth: 0 }} onClick={handleToggleExpand}>
          <span style={{
            fontWeight: '600',
            fontSize: '16px',
            color: '#374151'
          }}>
            {agreement.agreementTitle}
          </span>
          {agreement.addedToPayroll && (
            <span style={{
              marginLeft: '8px',
              background: '#ede9fe',
              color: '#6d28d9',
              borderRadius: '999px',
              padding: '2px 10px',
              fontSize: '11px',
              fontWeight: 600,
              whiteSpace: 'nowrap'
            }}>
              🔒 Added in payroll{agreement.payrollPeriodLabel ? ` · ${agreement.payrollPeriodLabel}` : ''}
            </span>
          )}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '16px',
          marginTop: '4px',
          fontSize: '13px',
          color: '#6b7280'
        }}>
          <span>{t("savedFiles.rows.filesCount", { count: agreement.fileCount })}</span>
          <span>{formatTimeAgo(agreement.latestUpdate)}</span>
          {agreement.hasUploads && (
              <span style={{
                background: '#fef3c7',
                color: '#92400e',
                padding: '2px 6px',
                borderRadius: '4px',
                fontSize: '11px',
                fontWeight: '600',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}>
                <FontAwesomeIcon icon={faCloudUploadAlt} style={{ fontSize: '10px' }} />
                {t("savedFiles.rows.bigin")}
              </span>
            )}
            {agreement.isDraftOnly && (
              <span style={{
                background: getStatusConfig('draft').color,
                color: '#fff',
                padding: '2px 6px',
                borderRadius: '4px',
                fontSize: '11px',
                fontWeight: '600',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}>
                <FontAwesomeIcon icon={faFileAlt} style={{ fontSize: '10px' }} />
                {t("savedFiles.status.draft")}
              </span>
          )}
        </div>
        {}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          marginTop: '6px',
          flexWrap: 'wrap'
        }}>
          {createdBy && (
            <span style={{
              background: '#dcfce7',
              color: '#16a34a',
              padding: '2px 8px',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: '500',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px'
            }}>
              <FontAwesomeIcon icon={faUserPlus} style={{ fontSize: '9px' }} />
              {t("savedFiles.rows.created", { name: createdBy })}
            </span>
          )}
          {agreement.isMigrated && (
            <span
              className="ag-migrated-badge"
              title={
                agreement.migratedFromEnv
                  ? `Migrated from ${agreement.migratedFromEnv}${agreement.migratedBy ? ` by ${agreement.migratedBy}` : ''}`
                  : undefined
              }
            >
              <FontAwesomeIcon icon={faCloudArrowUp} style={{ fontSize: '9px' }} />
              {t("savedFiles.filters.migratedBadge")}
            </span>
          )}
          {lastEditedBy && lastEditedBy !== createdBy && (
            <span style={{
              background: '#dbeafe',
              color: '#2563eb',
              padding: '2px 8px',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: '500',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px'
            }}>
              <FontAwesomeIcon icon={faEdit} style={{ fontSize: '9px' }} />
              {formattedEditTime
                ? t("savedFiles.rows.editedWithTime", { name: lastEditedBy, time: formattedEditTime })
                : t("savedFiles.rows.edited", { name: lastEditedBy })}
            </span>
          )}
          {lastEditedBy && lastEditedBy === createdBy && formattedEditTime && (
            <span style={{
              background: '#fef3c7',
              color: '#92400e',
              padding: '2px 8px',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: '500',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px'
            }}>
              <FontAwesomeIcon icon={faEdit} style={{ fontSize: '9px' }} />
              {t("savedFiles.rows.lastEdit", { time: formattedEditTime })}
            </span>
          )}
        </div>
        {isTrashView && agreementDeletionInfo && (
          <div style={{
            marginTop: '4px',
            fontSize: '12px',
            color: '#9ca3af'
          }}>
            {t("savedFiles.rows.deleted", { info: agreementDeletionInfo })}
          </div>
        )}
      </div>
        </div>

        <div className="agreement-actions" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          {agreement.startDate && agreement.contractMonths && (
            <AgreementTimelineBadge
              startDate={agreement.startDate}
              contractMonths={agreement.contractMonths}
              compact={true}
              showCalendarIcon={!isTrashView}
              onDateChange={handleDateChange}
              agreementId={agreement.id}
            />
          )}

          {isTrashView ? (
            <>
              <button
                style={{
                  background: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  borderRadius: '6px',
                  padding: '6px 8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '12px',
                  color: '#10b981',
                  fontWeight: '500'
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onRestore('folder', agreement.id, agreement.agreementTitle);
                }}
                title={t("savedFiles.rows.restoreAgreementTitle")}
              >
                <FontAwesomeIcon icon={faRedo} style={{ fontSize: '10px' }} />
                <span className="ag-act-label">{t("savedFiles.rows.restore")}</span>
              </button>

              {agreement.isDeleted === true && (
                <button
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fca5a5',
                    borderRadius: '6px',
                    padding: '6px 8px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '12px',
                    color: '#dc2626',
                    fontWeight: '500'
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete();
                  }}
                  title={t("savedFiles.rows.permanentDeleteAgreementTitle")}
                >
                  <FontAwesomeIcon icon={faTrash} style={{ fontSize: '10px' }} />
                  <span className="ag-act-label">{t("savedFiles.rows.permanentDelete")}</span>
                </button>
              )}
            </>
          ) : (
            <>
              {canStartSignature && (
                <button
                  style={{
                    background: signatureButton.background,
                    border: signatureButton.border,
                    borderRadius: '6px',
                    padding: '6px 8px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '12px',
                    color: '#fff',
                    fontWeight: '500'
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleReadyForSignature();
                  }}
                  title={signatureButton.title}
                >
                  {signatureButton.icon}
                  <span className="ag-act-label">{signatureButton.label}</span>
                </button>
              )}

              <button
                style={{
                  background: '#f97316',
                  border: '1px solid #ea580c',
                  borderRadius: '6px',
                  padding: '6px 8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '12px',
                  color: '#fff',
                  fontWeight: '500',
                  opacity: uploadableFiles.length > 0 ? 1 : 0.5
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleZohoUpload();
                }}
                disabled={uploadableFiles.length === 0}
                title={t("savedFiles.rows.uploadFilesToBiginTitle", { count: uploadableFiles.length })}
              >
                <FontAwesomeIcon icon={faCloudUploadAlt} style={{ fontSize: '10px' }} />
                <span className="ag-act-label">{t("savedFiles.rows.bigin")}</span>
              </button>

              <button
                style={{
                  background: '#16a34a',
                  border: '1px solid #15803d',
                  borderRadius: '6px',
                  padding: '6px 8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '12px',
                  color: '#fff',
                  fontWeight: '500',
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleTaskCreate();
                }}
                title={t("savedFiles.rows.createTaskTitle")}
              >
                <FontAwesomeIcon icon={faTasks} style={{ fontSize: '10px' }} />
                <span className="ag-act-label">{t("savedFiles.rows.task")}</span>
              </button>

              <button
                style={{
                  background: '#f3f4f6',
                  border: '1px solid #d1d5db',
                  borderRadius: '6px',
                  padding: '6px 8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '12px',
                  color: '#374151',
                  fontWeight: '500'
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleAddFile();
                }}
                title={t("savedFiles.rows.addFileTitle")}
              >
                <FontAwesomeIcon icon={faPlus} style={{ fontSize: '10px' }} />
                <span className="ag-act-label">{t("savedFiles.rows.add")}</span>
              </button>

              <PushToProductionButton
                agreementId={agreement.id}
                agreementTitle={agreement.agreementTitle}
              />

              {showAgreementLevelEdit && (
                <button
                  style={{
                    background: '#3b82f6',
                    border: '1px solid #2563eb',
                    borderRadius: '6px',
                    padding: '6px 8px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '12px',
                    color: '#fff',
                    fontWeight: '500'
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleEditAgreement();
                  }}
                  title={t("savedFiles.rows.editDraftAgreementTitle")}
                >
                  <FontAwesomeIcon icon={faPencilAlt} style={{ fontSize: '10px' }} />
                  <span className="ag-act-label">{t("savedFiles.rows.editAgreement")}</span>
                </button>
              )}

              <button
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fca5a5',
                  borderRadius: '6px',
                  padding: '6px 8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '12px',
                  color: '#dc2626',
                  fontWeight: '500',
                  marginLeft: '8px'
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete();
                }}
                title={t("savedFiles.rows.deleteAgreementTitle")}
              >
                <FontAwesomeIcon icon={faTrash} style={{ fontSize: '10px' }} />
                <span className="ag-act-label">{t("savedFiles.rows.delete")}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {isExpanded && (
        <div style={{ padding: '0 16px 16px' }}>
          {agreement.files.map((file) => (
            <FileRow
              key={file.id}
              file={file}
              isSelected={selectedFiles[file.id] || false}
              statusChangeLoading={statusChangeLoading[file.id] || false}
              isInAdminContext={isInAdminContext}
              watermarkEnabled={fileWatermarkStates.get(file.id) || false}
              onToggleSelection={onFileToggleSelection}
              onView={onView}
              onDownload={onDownload}
              onEmail={onEmail}
              onZohoUpload={onZohoUpload}
              onEdit={onEdit}
              onStatusChange={onStatusChange}
              onWatermarkToggle={onWatermarkToggle}
              onDelete={onDelete}
              onRestore={onRestore}
              isTrashView={isTrashView}
            />
          ))}
        </div>
      )}
    </div>
  );
}, (prevProps, nextProps) => {
  const prevWatermarkStr = JSON.stringify(Array.from(prevProps.fileWatermarkStates.entries()));
  const nextWatermarkStr = JSON.stringify(Array.from(nextProps.fileWatermarkStates.entries()));

  return (
    prevProps.agreement.id === nextProps.agreement.id &&
    prevProps.isExpanded === nextProps.isExpanded &&
    prevProps.selectionState === nextProps.selectionState &&
    prevProps.agreement.latestUpdate === nextProps.agreement.latestUpdate &&
    prevProps.agreement.fileCount === nextProps.agreement.fileCount &&
    prevProps.isTrashView === nextProps.isTrashView &&
    prevProps.onAgreementTaskCreate === nextProps.onAgreementTaskCreate &&
    prevProps.onReadyForSignature === nextProps.onReadyForSignature &&
    JSON.stringify(prevProps.agreement.signature) === JSON.stringify(nextProps.agreement.signature) &&
    JSON.stringify(prevProps.selectedFiles) === JSON.stringify(nextProps.selectedFiles) &&
    JSON.stringify(prevProps.statusChangeLoading) === JSON.stringify(nextProps.statusChangeLoading) &&
    prevWatermarkStr === nextWatermarkStr
  );
});

AgreementRow.displayName = 'AgreementRow';
