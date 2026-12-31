import React, { useEffect, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { MdRefresh, MdCheckCircle, MdError, MdSync, MdSchedule, MdHistory, MdWarning, MdDeleteForever } from 'react-icons/md';
import { mapDistanceApi, MapDistanceSyncJob } from '../../../backendservice/api/mapDistanceApi';
import { routestarCustomersApi, CustomerSyncJob } from '../../../backendservice/api/routestarCustomersApi';
import { accountTypeApi, NewLocationHistoryEntry } from '../../../backendservice/api/accountTypeApi';
import './SyncHistoryTab.css';

const AUTO_WINDOW_HOURS = 36;

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleString();
}

function timeAgoLabel(dateStr: string | null, neverLabel: string): string {
  if (!dateStr) return neverLabel;
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function isAutomatic(startedBy: string | undefined): boolean {
  if (!startedBy) return false;
  return startedBy.includes('scheduler') || startedBy.includes('auto-distance');
}

function startedByLabel(startedBy: string | undefined, t: (key: string) => string): string {
  if (!startedBy) return '-';
  if (startedBy.includes('auto-distance')) return t('adminTools.syncHistory.startedByAutoDistance');
  if (startedBy.includes('scheduler')) return t('adminTools.syncHistory.startedByScheduler');
  return t('adminTools.syncHistory.startedByAdmin');
}

function statusIcon(status: string) {
  switch (status) {
    case 'success':
    case 'completed':
      return <MdCheckCircle size={16} color="#059669" />;
    case 'failed':
      return <MdError size={16} color="#dc2626" />;
    case 'partial':
      return <MdWarning size={16} color="#d97706" />;
    case 'running':
      return <MdSync size={16} color="#2563eb" className="sht-spin" />;
    default:
      return <MdSchedule size={16} color="#64748b" />;
  }
}

export const SyncHistoryTab: React.FC = () => {
  const { t } = useTranslation();
  const [customerHistory, setCustomerHistory] = useState<CustomerSyncJob[]>([]);
  const [distanceHistory, setDistanceHistory] = useState<MapDistanceSyncJob[]>([]);
  const [newLocationHistory, setNewLocationHistory] = useState<NewLocationHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingAddress, setDeletingAddress] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [custHist, distHist, newLocHist] = await Promise.all([
      routestarCustomersApi.getSyncHistory(),
      mapDistanceApi.getSyncHistory(),
      accountTypeApi.getNewLocationHistory(),
    ]);
    setCustomerHistory(custHist);
    setDistanceHistory(distHist);
    setNewLocationHistory(newLocHist);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDeleteNewLocation = async (formattedAddress: string) => {
    setDeletingAddress(formattedAddress);
    const ok = await accountTypeApi.deleteNewLocationHistory(formattedAddress);
    if (ok) {
      setNewLocationHistory((prev) => prev.filter((entry) => entry.formattedAddress !== formattedAddress));
    }
    setDeletingAddress(null);
  };

  const lastAutoCustomerSync = customerHistory.find((job) => isAutomatic(job.startedBy))?.startedAt || null;
  const lastAutoDistanceSync = distanceHistory.find((job) => isAutomatic(job.startedBy))?.startedAt || null;

  const isOverdue = (dateStr: string | null) => {
    if (!dateStr) return true;
    const hours = (Date.now() - new Date(dateStr).getTime()) / 3600000;
    return hours > AUTO_WINDOW_HOURS;
  };

  const customerOverdue = isOverdue(lastAutoCustomerSync);
  const distanceOverdue = isOverdue(lastAutoDistanceSync);

  return (
    <div className="sht-container">
      <div className="sht-header">
        <div>
          <h2 className="sht-title">{t('adminTools.syncHistory.title')}</h2>
          <p className="sht-subtitle">{t('adminTools.syncHistory.subtitle')}</p>
        </div>
        <button className="sht-refresh-btn" onClick={load} disabled={loading}>
          <MdRefresh size={16} className={loading ? 'sht-spin' : ''} />
          {t('adminTools.syncHistory.refresh')}
        </button>
      </div>

      <div className="sht-at-a-glance">
        <div className={`sht-glance-card ${customerOverdue ? 'sht-glance-card--overdue' : 'sht-glance-card--healthy'}`}>
          <div className="sht-glance-label">{t('adminTools.syncHistory.lastAutoCustomerSync')}</div>
          <div className="sht-glance-value">{timeAgoLabel(lastAutoCustomerSync, t('adminTools.syncHistory.never'))}</div>
          <div className="sht-glance-status">
            {customerOverdue ? t('adminTools.syncHistory.statusOverdue') : t('adminTools.syncHistory.statusHealthy')}
          </div>
        </div>
        <div className={`sht-glance-card ${distanceOverdue ? 'sht-glance-card--overdue' : 'sht-glance-card--healthy'}`}>
          <div className="sht-glance-label">{t('adminTools.syncHistory.lastAutoDistanceSync')}</div>
          <div className="sht-glance-value">{timeAgoLabel(lastAutoDistanceSync, t('adminTools.syncHistory.never'))}</div>
          <div className="sht-glance-status">
            {distanceOverdue ? t('adminTools.syncHistory.statusOverdue') : t('adminTools.syncHistory.statusHealthy')}
          </div>
        </div>
      </div>

      <section className="sht-section">
        <h3 className="sht-section-title">{t('adminTools.syncHistory.customerSyncTitle')}</h3>
        {customerHistory.length === 0 ? (
          <div className="sht-empty">
            <MdHistory size={40} />
            <h4>{t('adminTools.syncHistory.noHistoryTitle')}</h4>
            <p>{t('adminTools.syncHistory.noHistoryText')}</p>
          </div>
        ) : (
          <div className="sht-table-container">
            <table className="sht-table">
              <thead>
                <tr>
                  <th>{t('adminTools.syncHistory.colStartedBy')}</th>
                  <th>{t('adminTools.syncHistory.colStatus')}</th>
                  <th>{t('adminTools.syncHistory.colStarted')}</th>
                  <th>{t('adminTools.syncHistory.colCompleted')}</th>
                  <th>{t('adminTools.syncHistory.colResult')}</th>
                </tr>
              </thead>
              <tbody>
                {customerHistory.map((job) => (
                  <tr key={job._id}>
                    <td>{startedByLabel(job.startedBy, t)}</td>
                    <td>
                      <span className={`sht-status-badge sht-status-badge--${job.status}`}>
                        {statusIcon(job.status)}
                        <span>{job.status}</span>
                      </span>
                    </td>
                    <td>{formatDate(job.startedAt)}</td>
                    <td>{formatDate(job.completedAt)}</td>
                    <td>
                      {job.error
                        ? job.error
                        : t('adminTools.syncHistory.customersCount', {
                            read: job.readCount,
                            saved: job.savedCount,
                            mapped: job.mappedCount,
                          })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="sht-section">
        <h3 className="sht-section-title">{t('adminTools.syncHistory.distanceSyncTitle')}</h3>
        {distanceHistory.length === 0 ? (
          <div className="sht-empty">
            <MdHistory size={40} />
            <h4>{t('adminTools.syncHistory.noHistoryTitle')}</h4>
            <p>{t('adminTools.syncHistory.noHistoryText')}</p>
          </div>
        ) : (
          <div className="sht-table-container">
            <table className="sht-table">
              <thead>
                <tr>
                  <th>{t('adminTools.syncHistory.colStartedBy')}</th>
                  <th>{t('adminTools.syncHistory.colStatus')}</th>
                  <th>{t('adminTools.syncHistory.colStarted')}</th>
                  <th>{t('adminTools.syncHistory.colCompleted')}</th>
                  <th>{t('adminTools.syncHistory.colResult')}</th>
                </tr>
              </thead>
              <tbody>
                {distanceHistory.map((job) => (
                  <tr key={job._id}>
                    <td>{startedByLabel(job.startedBy, t)}</td>
                    <td>
                      <span className={`sht-status-badge sht-status-badge--${job.status}`}>
                        {statusIcon(job.status)}
                        <span>{job.status}</span>
                      </span>
                    </td>
                    <td>{formatDate(job.startedAt)}</td>
                    <td>{formatDate(job.completedAt)}</td>
                    <td>
                      {t('adminTools.syncHistory.distanceCount', {
                        processed: job.successfulCustomers,
                        total: job.totalCustomers,
                        records: job.recordsCreated,
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="sht-section">
        <h3 className="sht-section-title">{t('adminTools.syncHistory.newLocationTitle')}</h3>
        <p className="sht-subtitle">{t('adminTools.syncHistory.newLocationSubtitle')}</p>
        {newLocationHistory.length === 0 ? (
          <div className="sht-empty">
            <MdHistory size={40} />
            <h4>{t('adminTools.syncHistory.noHistoryTitle')}</h4>
            <p>{t('adminTools.syncHistory.noHistoryText')}</p>
          </div>
        ) : (
          <div className="sht-table-container">
            <table className="sht-table">
              <thead>
                <tr>
                  <th>{t('adminTools.syncHistory.colAddress')}</th>
                  <th>{t('adminTools.syncHistory.colAccountType')}</th>
                  <th>{t('adminTools.syncHistory.colNearest')}</th>
                  <th>{t('adminTools.syncHistory.colCompleted')}</th>
                  <th>{t('adminTools.syncHistory.colAction')}</th>
                </tr>
              </thead>
              <tbody>
                {newLocationHistory.map((entry) => (
                  <tr key={entry.jobId}>
                    <td>{entry.formattedAddress}</td>
                    <td>
                      {entry.accountType ? (
                        <span className={`sht-status-badge sht-status-badge--${entry.accountType === 'Pit' ? 'failed' : 'success'}`}>
                          {entry.accountType}
                        </span>
                      ) : '-'}
                    </td>
                    <td>
                      {entry.nearestDestination
                        ? `${entry.drivingTimeMinutes ?? '?'} min to ${entry.nearestDestination}`
                        : t('adminTools.syncHistory.noNearbyCustomers')}
                    </td>
                    <td>{formatDate(entry.completedAt)}</td>
                    <td>
                      <button
                        className="sht-refresh-btn"
                        onClick={() => handleDeleteNewLocation(entry.formattedAddress)}
                        disabled={deletingAddress === entry.formattedAddress}
                        title={t('adminTools.syncHistory.clearCacheTitle')}
                      >
                        <MdDeleteForever size={16} />
                        {t('adminTools.syncHistory.clearCache')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default SyncHistoryTab;
