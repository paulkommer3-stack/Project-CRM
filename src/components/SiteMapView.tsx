import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MapPinPlus } from 'lucide-react';
import type {
  CRMRecord,
  CRMSettings,
  CRMUser,
  RecordType,
  RolePermissionProfile,
  TabId,
} from '../types/crm';
import {
  canUserEditRecord,
  canUserViewRecord,
  escapeHTML,
  formatStageDisplay,
  formatZAR,
  getActiveTileConfig,
  getKnownFinancialYears,
  getRecordFinancialYear,
  getStageLabel,
  isProjectOverdue,
} from '../data/crmData';

interface SiteMapViewProps {
  active: boolean;
  currentUser: CRMUser;
  perms: RolePermissionProfile;
  settings: CRMSettings;
  visibleActiveRecords: CRMRecord[];
  onUpdateCoordinates: (id: string, lat: number, lng: number, ref: string) => void;
  onOpenRecord: (id: string | null, type: RecordType) => void;
  onSwitchTab?: (tab: TabId) => void;
}

export const SiteMapView: React.FC<SiteMapViewProps> = ({
  active,
  currentUser,
  perms,
  settings,
  visibleActiveRecords,
  onUpdateCoordinates,
  onOpenRecord,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [stageFilter, setStageFilter] = useState('ALL');
  const [repFilter, setRepFilter] = useState('ALL');
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [fyFilter, setFyFilter] = useState('ALL');

  const lockRepToSelf = perms.recordViewScope === 'own';
  const effectiveRepFilter = lockRepToSelf ? currentUser.name : repFilter;

  const canEditRec = (rec: CRMRecord) => {
    if (!perms.editMapPins) return false;
    return canUserEditRecord(rec, currentUser.name, perms.editScope);
  };

  const filteredRecords = useMemo(() => {
    const q = search.toLowerCase().trim();
    return visibleActiveRecords.filter((r) => {
      if (typeof r.lat !== 'number' || typeof r.lng !== 'number') return false;
      const st = formatStageDisplay(r.stage);
      if (typeFilter !== 'ALL' && r.type !== typeFilter) return false;
      if (stageFilter !== 'ALL' && st !== stageFilter) return false;
      if (effectiveRepFilter !== 'ALL' && !canUserViewRecord(r, effectiveRepFilter, 'own')) {
        return false;
      }
      if (supplierFilter !== 'ALL' && r.supplier !== supplierFilter) return false;
      if (fyFilter !== 'ALL' && getRecordFinancialYear(r) !== fyFilter) return false;
      if (
        q &&
        !`${r.ref} ${r.name} ${r.client} ${r.location} ${r.supplier} ${r.rep}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    visibleActiveRecords,
    search,
    typeFilter,
    stageFilter,
    effectiveRepFilter,
    supplierFilter,
    fyFilter,
  ]);

  const tileCfg = useMemo(() => getActiveTileConfig(settings), [settings]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current).setView([-33.94, 18.62], 10);
    const markersLayer = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    markersLayerRef.current = markersLayer;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
      tileLayerRef.current = null;
    };
  }, []);

  // Update tile layer when config changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const layer = L.tileLayer(tileCfg.url, {
      attribution: tileCfg.attr,
      ...(tileCfg.tileSize ? { tileSize: tileCfg.tileSize, zoomOffset: tileCfg.zoomOffset } : {}),
    }).addTo(map);
    tileLayerRef.current = layer;
  }, [tileCfg]);

  // Invalidate size when tab becomes active or container resizes
  useEffect(() => {
    if (active && mapInstanceRef.current) {
      const id = setTimeout(() => {
        mapInstanceRef.current?.invalidateSize({ animate: false });
      }, 80);
      return () => clearTimeout(id);
    }
  }, [active]);

  useEffect(() => {
    const el = mapContainerRef.current;
    const map = mapInstanceRef.current;
    if (!el || !map || typeof ResizeObserver === 'undefined') return;

    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Render markers when filteredRecords change
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    filteredRecords.forEach((r) => {
      const st = formatStageDisplay(r.stage);
      const overdue = isProjectOverdue(r);
      const color = overdue
        ? '#e11d48'
        : r.type === 'lead'
        ? '#4f46e5'
        : st === 'Supplied'
        ? '#d97706'
        : '#059669';

      const icon = L.divIcon({
        className: '',
        html: `<div style="width:16px;height:16px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.35);"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });

      const marker = L.marker([r.lat, r.lng], {
        icon,
        draggable: canEditRec(r),
      });

      marker.on('dragend', (e) => {
        const pos = e.target.getLatLng();
        onUpdateCoordinates(
          r.id,
          Number(pos.lat.toFixed(5)),
          Number(pos.lng.toFixed(5)),
          r.ref
        );
      });

      const popupEl = document.createElement('div');
      popupEl.style.cssText =
        'padding:14px;min-width:240px;max-width:280px;font-family:Plus Jakarta Sans,sans-serif;color:#0f172a;';
      popupEl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;">
          <span style="font-family:monospace;font-size:11px;font-weight:800;color:#4f46e5;">${escapeHTML(r.ref)}</span>
          <span style="padding:2px 8px;font-size:10px;font-weight:800;background:#f1f5f9;color:#0f172a;">${escapeHTML(getStageLabel(r.stage))}</span>
        </div>
        <div style="font-size:13px;font-weight:800;line-height:1.3;margin-bottom:4px;">${escapeHTML(r.name)}</div>
        <div style="font-size:11px;color:#475569;margin-bottom:8px;">${escapeHTML(r.client)} · <strong>${escapeHTML(r.location)}</strong></div>
        <div style="font-size:11px;border-top:1px solid #e2e8f0;padding-top:6px;margin-bottom:8px;">
          <div><strong>Consultant:</strong> ${escapeHTML(r.rep)}</div>
          <div><strong>Value:</strong> <span class="${!perms.canSeeFinancials ? 'sensitive-value' : ''}" style="font-weight:800;color:#059669;">${formatZAR(r.value)}</span></div>
        </div>
      `;

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.textContent = 'Open Record';
      openBtn.style.cssText =
        'width:100%;padding:6px 10px;background:#4f46e5;color:#ffffff;font-size:11px;font-weight:700;border:none;cursor:pointer;';
      openBtn.onclick = () => onOpenRecord(r.id, r.type);
      popupEl.appendChild(openBtn);

      marker.bindPopup(popupEl);
      marker.addTo(layer);
    });
  }, [filteredRecords, perms.canSeeFinancials, onOpenRecord, onUpdateCoordinates]);

  const resetFilters = () => {
    setSearch('');
    setTypeFilter('ALL');
    setStageFilter('ALL');
    setRepFilter('ALL');
    setSupplierFilter('ALL');
    setFyFilter('ALL');
  };

  return (
    <section className="flex-1 h-full min-h-0 flex flex-col gap-2.5 sm:gap-3.5">
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
        <div>
          <h1 className="text-lg sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
            Western Cape Site Map
          </h1>
          <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
            Filter active leads, WIP sites &amp; Recently Supplied projects across the Western Cape
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-[11px] font-bold">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-indigo-600 inline-block" /> Lead
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-emerald-600 inline-block" /> WIP
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-amber-600 inline-block" /> Recently Supplied
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-rose-600 inline-block" /> Overdue
          </span>
          {perms.createRecords && (
            <button
              type="button"
              onClick={() => onOpenRecord(null, 'lead')}
              className="px-2.5 sm:px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <MapPinPlus className="w-3.5 h-3.5" />
              <span>New Site Pin</span>
            </button>
          )}
        </div>
      </div>

      <div className="shrink-0 p-2.5 sm:p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search suburb, client, ref #..."
          className="col-span-2 sm:flex-1 sm:min-w-[170px] px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        />
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="ALL">All Types</option>
          <option value="lead">Leads Only</option>
          <option value="project">Projects Only</option>
        </select>
        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="ALL">All Stages</option>
          <option value="Spec">Spec</option>
          <option value="Tender">Tender</option>
          <option value="Negotiating">Negotiation</option>
          <option value="WIP">WIP</option>
          <option value="Supplied">Recently Supplied</option>
        </select>
        <select
          value={effectiveRepFilter}
          disabled={lockRepToSelf}
          onChange={(e) => setRepFilter(e.target.value)}
          className="px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:opacity-60"
        >
          {lockRepToSelf ? (
            <option value={currentUser.name}>{currentUser.name} (Own Pins)</option>
          ) : (
            <>
              <option value="ALL">All Consultants</option>
              {settings.users.map((u) => (
                <option key={u.id} value={u.name}>
                  {u.name}
                </option>
              ))}
            </>
          )}
        </select>
        <select
          value={supplierFilter}
          onChange={(e) => setSupplierFilter(e.target.value)}
          className="px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="ALL">All Suppliers</option>
          {settings.suppliers.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={fyFilter}
          onChange={(e) => setFyFilter(e.target.value)}
          className="px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="ALL">All FY</option>
          {getKnownFinancialYears(visibleActiveRecords).map((fy) => (
            <option key={fy} value={fy}>
              {fy}
            </option>
          ))}
        </select>
        <div className="flex items-center justify-between sm:justify-end gap-2 sm:ml-auto">
          <button
            type="button"
            onClick={resetFilters}
            className="px-2.5 sm:px-3 py-1.5 sm:py-2 border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Reset
          </button>
          <span className="text-[11px] sm:text-xs font-black text-indigo-600 dark:text-indigo-400 font-mono tabular-nums whitespace-nowrap">
            {filteredRecords.length} pin{filteredRecords.length === 1 ? '' : 's'} shown
          </span>
        </div>
      </div>

      <div className="flex-1 min-h-[200px] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900">
        <div ref={mapContainerRef} id="crm-map" className="w-full flex-1 h-full min-h-[200px]" />
      </div>
    </section>
  );
};
