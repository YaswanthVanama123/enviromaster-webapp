import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { MdRefresh, MdHistory, MdDeleteForever, MdSearch } from 'react-icons/md';
import { accountTypeApi, NewLocationHistoryEntry } from '../../../backendservice/api/accountTypeApi';
import '../sync-history/SyncHistoryTab.css';

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleString();
}

export const StoredLocationsTab: React.FC = () => {
  const { t } = useTranslation();
  const [locations, setLocations] = useState<NewLocationHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingAddress, setDeletingAddress] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const data = await accountTypeApi.getNewLocationHistory();
    setLocations(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async (formattedAddress: string) => {
    setDeletingAddress(formattedAddress);
    const ok = await accountTypeApi.deleteNewLocationHistory(formattedAddress);
    if (ok) {
      setLocations((prev) => prev.filter((entry) => entry.formattedAddress !== formattedAddress));
    }
    setDeletingAddress(null);
  };

  const filteredLocations = useMemo(() => {
    if (!search.trim()) return locations;
    const q = search.trim().toLowerCase();
    return locations.filter((entry) => entry.formattedAddress.toLowerCase().includes(q));
  }, [locations, search]);

  return (
    <div className="sht-container">
      <div className="sht-header">
        <div>
          <h2 className="sht-title">{t('adminTools.storedLocations.title')}</h2>
          <p className="sht-subtitle">{t('adminTools.storedLocations.subtitle')}</p>
        </div>
        <button className="sht-refresh-btn" onClick={load} disabled={loading}>
          <MdRefresh size={16} className={loading ? 'sht-spin' : ''} />
          {t('adminTools.syncHistory.refresh')}
        </button>
      </div>

      <div className="sht-search-box">
        <MdSearch size={18} />
        <input
          type="text"
          className="sht-search-input"
          placeholder={t('adminTools.storedLocations.searchPlaceholder')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <section className="sht-section">
        {filteredLocations.length === 0 ? (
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
                {filteredLocations.map((entry) => (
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
                        ? `${entry.drivingTimeMinutes ?? '?'} min to ${entry.nearestDestination}${entry.nearestDestinationAddress ? ` (${entry.nearestDestinationAddress})` : ''}`
                        : t('adminTools.syncHistory.noNearbyCustomers')}
                    </td>
                    <td>{formatDate(entry.completedAt)}</td>
                    <td>
                      <button
                        className="sht-refresh-btn"
                        onClick={() => handleDelete(entry.formattedAddress)}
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

export default StoredLocationsTab;
