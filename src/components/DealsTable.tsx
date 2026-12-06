import { useMemo, useState } from 'react';
import { flexRender, RowSelectionState, SortingState } from '@tanstack/react-table';
import {
  LegacyColumnDef,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useLegacyTable,
} from '@tanstack/react-table/legacy';
import * as Popover from '@radix-ui/react-popover';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Filter,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import {
  Campaign,
  Deal,
  DEAL_STAGES,
  LostReason,
  LOST_REASONS,
  UserIdentity,
} from '../shared/types';
import {
  checkDealEvidence,
  daysBetween,
  formatINR,
  getDealCashBaseAmount,
  getTodayIso,
} from '../shared/analytics';
import { OUTREACH_OWNERS } from '../lib/api';
import { StageTextLabel, TableSkeleton } from './ui/RagBadge';
import { ConfirmModal } from './modals/ConfirmModal';

interface DealsTableProps {
  deals: Deal[];
  campaigns: Campaign[];
  identity: UserIdentity;
  isLoading: boolean;
  onEditDeal: (deal: Deal) => void;
  onVerifyPayment: (deal: Deal) => void;
  onBulkAction: (payload: {
    dealIds: string[];
    action: 'reassign_owner' | 'mark_lost' | 'log_followup';
    owner?: string;
    lostReason?: LostReason;
  }) => Promise<void>;
  isBulkPending: boolean;
}

export function DealsTable({
  deals,
  campaigns,
  identity,
  isLoading,
  onEditDeal,
  onVerifyPayment,
  onBulkAction,
  isBulkPending,
}: DealsTableProps) {
  const today = getTodayIso();
  const [globalFilter, setGlobalFilter] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [ownerFilter, setOwnerFilter] = useState<string>('ALL');
  const [sorting, setSorting] = useState<SortingState>([
    { id: 'cashValue', desc: true },
  ]);
  const [columnVisibility, setColumnVisibility] = useState<Record<string, boolean>>({
    packageTier: false,
  });
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [reassignOwner, setReassignOwner] = useState<string>('Ananya');
  const [lostModalOpen, setLostModalOpen] = useState(false);
  const [bulkLostReason, setBulkLostReason] = useState<LostReason>('timing');

  const campaignMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of campaigns) map.set(c.id, c.name);
    return map;
  }, [campaigns]);

  const filteredData = useMemo(() => {
    const q = globalFilter.trim().toLowerCase();
    return deals.filter((d) => {
      if (stageFilter !== 'ALL' && d.stage !== stageFilter) return false;
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
      if (ownerFilter !== 'ALL' && d.owner !== ownerFilter) return false;
      if (!q) return true;
      return (
        d.sponsorName.toLowerCase().includes(q) ||
        d.contactName.toLowerCase().includes(q) ||
        d.owner.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        (campaignMap.get(d.campaignId) || '').toLowerCase().includes(q)
      );
    });
  }, [deals, globalFilter, stageFilter, statusFilter, ownerFilter, campaignMap]);

  const columns = useMemo<LegacyColumnDef<Deal, unknown>[]>(
    () => [
      {
        id: 'select',
        header: ({ table }) => (
          <input
            type="checkbox"
            aria-label="Select all visible deals"
            checked={table.getIsAllPageRowsSelected()}
            onChange={table.getToggleAllPageRowsSelectedHandler()}
            className="h-3.5 w-3.5 rounded border-white/20 bg-[#0F1116] accent-blue-600 cursor-pointer"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            aria-label={`Select ${row.original.sponsorName}`}
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
            className="h-3.5 w-3.5 rounded border-white/20 bg-[#0F1116] accent-blue-600 cursor-pointer"
          />
        ),
        enableSorting: false,
        enableHiding: false,
      },
      {
        accessorKey: 'sponsorName',
        header: 'Sponsor',
        cell: ({ row }) => {
          const d = row.original;
          const ev = checkDealEvidence(d);
          return (
            <div className="min-w-[170px]">
              <button
                type="button"
                onClick={() => onEditDeal(d)}
                className="text-left text-sm font-medium text-slate-100 hover:text-blue-400 transition-colors"
              >
                {d.sponsorName}
              </button>
              <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                <span>{d.category}</span>
                <span aria-hidden="true">·</span>
                <span>{d.contactName}</span>
                {!ev.complete && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-400">Missing evidence</span>
                  </>
                )}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'campaignId',
        header: 'Campaign',
        cell: ({ row }) => (
          <span className="text-xs text-slate-300 max-w-[170px] truncate block" title={campaignMap.get(row.original.campaignId)}>
            {row.original.campaignId}
          </span>
        ),
      },
      {
        accessorKey: 'owner',
        header: 'Owner',
        cell: ({ row }) => (
          <span className="text-xs text-slate-300 whitespace-nowrap">{row.original.owner}</span>
        ),
      },
      {
        accessorKey: 'stage',
        header: 'Stage',
        cell: ({ row }) => (
          <StageTextLabel stage={row.original.stage} status={row.original.status} />
        ),
      },
      {
        accessorKey: 'packageTier',
        header: 'Package',
        cell: ({ row }) => (
          <span className="text-xs text-slate-300 whitespace-nowrap">{row.original.packageTier}</span>
        ),
      },
      {
        id: 'cashValue',
        accessorFn: (row) => getDealCashBaseAmount(row),
        header: () => <div className="text-right">Cash Value</div>,
        cell: ({ row }) => {
          const d = row.original;
          const cashAmt = getDealCashBaseAmount(d);
          return (
            <div className="text-right">
              <div className="text-sm font-mono-num text-slate-100">{formatINR(cashAmt)}</div>
              {d.cashSharePct < 100 && (
                <div className="text-[11px] font-mono-num text-amber-400">
                  {d.cashSharePct}% cash
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'aging',
        accessorFn: (row) => daysBetween(row.lastActivityDate, today),
        header: () => <div className="text-right">Aging</div>,
        cell: ({ row }) => {
          const age = daysBetween(row.original.lastActivityDate, today);
          const stale = row.original.status === 'Open' && age > 10;
          return (
            <div
              className={`text-right text-xs font-mono-num whitespace-nowrap ${
                stale ? 'text-rose-400 font-medium' : 'text-slate-400'
              }`}
            >
              {age}d{stale ? ' stale' : ''}
            </div>
          );
        },
      },
      {
        accessorKey: 'nextAction',
        header: 'Next Action',
        cell: ({ row }) => {
          const d = row.original;
          return (
            <div className="max-w-[230px]">
              <div className="text-xs text-slate-300 truncate" title={d.nextAction}>
                {d.status === 'Lost' ? `Lost: ${d.lostReason || 'untagged'}` : d.nextAction}
              </div>
              <div className="text-[11px] font-mono-num text-slate-500 mt-0.5">
                Due {d.nextActionDeadline}
              </div>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: '',
        enableHiding: false,
        cell: ({ row }) => {
          const d = row.original;
          const canVerify =
            d.stage === 'Signed' &&
            d.status !== 'Lost' &&
            (identity.role === 'Finance Lead' || identity.role === 'Sponsorship Lead');
          return (
            <div className="flex items-center justify-end gap-2">
              {canVerify && (
                <button
                  type="button"
                  onClick={() => onVerifyPayment(d)}
                  className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 transition-colors whitespace-nowrap"
                >
                  Verify Pay
                </button>
              )}
              <button
                type="button"
                onClick={() => onEditDeal(d)}
                className="rounded border border-white/[0.08] px-2.5 py-1 text-xs text-slate-300 hover:bg-white/[0.06] transition-colors whitespace-nowrap"
              >
                Edit
              </button>
            </div>
          );
        },
      },
    ],
    [campaignMap, identity.role, onEditDeal, onVerifyPayment, today]
  );

  const table = useLegacyTable({
    data: filteredData,
    columns,
    state: {
      sorting,
      columnVisibility,
      rowSelection,
    },
    getRowId: (row: Deal) => row.id,
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageIndex: 0, pageSize: 8 },
    },
  });

  const selectedIds = Object.keys(rowSelection).filter((k) => rowSelection[k]);
  const activeFilterCount =
    (stageFilter !== 'ALL' ? 1 : 0) +
    (statusFilter !== 'ALL' ? 1 : 0) +
    (ownerFilter !== 'ALL' ? 1 : 0);

  const isMember = OUTREACH_OWNERS.includes(identity.name);

  return (
    <section className="rounded-lg border border-white/[0.07] bg-[#161922] overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.07]">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Pipeline & Deals Ledger
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {filteredData.length} of {deals.length} deals shown · Click any sponsor to update stage & evidence
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value)}
              placeholder="Search sponsor, contact, owner..."
              className="w-56 rounded-md border border-white/[0.09] bg-[#0F1116] pl-8 pr-7 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
            {globalFilter && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setGlobalFilter('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Filter to my name (SOP Section 6) */}
          {isMember && (
            <button
              type="button"
              onClick={() =>
                setOwnerFilter((prev) =>
                  prev === identity.name ? 'ALL' : identity.name
                )
              }
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                ownerFilter === identity.name
                  ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
                  : 'border-white/[0.09] bg-[#0F1116] text-slate-300 hover:bg-white/[0.05]'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>My Deals</span>
            </button>
          )}

          {/* Filters Popover */}
          <Popover.Root>
            <Popover.Trigger asChild>
              <button
                type="button"
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeFilterCount > 0
                    ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
                    : 'border-white/[0.09] bg-[#0F1116] text-slate-300 hover:bg-white/[0.05]'
                }`}
              >
                <Filter className="h-3.5 w-3.5" />
                <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                align="end"
                sideOffset={6}
                className="z-50 w-64 rounded-lg border border-white/[0.1] bg-[#14171F] p-4 shadow-xl space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">Filter Pipeline</span>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setStageFilter('ALL');
                        setStatusFilter('ALL');
                        setOwnerFilter('ALL');
                      }}
                      className="text-[11px] text-blue-400 hover:underline"
                    >
                      Reset all
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Stage</label>
                  <select
                    value={stageFilter}
                    onChange={(e) => setStageFilter(e.target.value)}
                    className="w-full rounded border border-white/[0.1] bg-[#0F1116] px-2 py-1.5 text-xs text-slate-200"
                  >
                    <option value="ALL">All Stages</option>
                    {DEAL_STAGES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Status</label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full rounded border border-white/[0.1] bg-[#0F1116] px-2 py-1.5 text-xs text-slate-200"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="Open">Open</option>
                    <option value="Won">Won</option>
                    <option value="Lost">Lost</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Owner</label>
                  <select
                    value={ownerFilter}
                    onChange={(e) => setOwnerFilter(e.target.value)}
                    className="w-full rounded border border-white/[0.1] bg-[#0F1116] px-2 py-1.5 text-xs text-slate-200"
                  >
                    <option value="ALL">All Owners</option>
                    {OUTREACH_OWNERS.map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                </div>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>

          {/* Column Visibility Popover */}
          <Popover.Root>
            <Popover.Trigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.09] bg-[#0F1116] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/[0.05] transition-colors whitespace-nowrap"
              >
                <Columns3 className="h-3.5 w-3.5" />
                <span>Columns</span>
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                align="end"
                sideOffset={6}
                className="z-50 w-48 rounded-lg border border-white/[0.1] bg-[#14171F] p-3 shadow-xl space-y-2"
              >
                <p className="text-xs font-semibold text-slate-200 mb-2">Toggle Columns</p>
                {table
                  .getAllLeafColumns()
                  .filter((col) => col.getCanHide())
                  .map((col) => (
                    <label
                      key={col.id}
                      className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={col.getIsVisible()}
                        onChange={col.getToggleVisibilityHandler()}
                        className="h-3.5 w-3.5 rounded accent-blue-600"
                      />
                      <span className="capitalize">{col.id.replace(/([A-Z])/g, ' $1')}</span>
                    </label>
                  ))}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </div>
      </div>

      {/* Contextual Bulk Actions Bar (Revealed strictly on row selection) */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-blue-500/[0.08] border-b border-blue-500/20 px-5 py-2.5">
          <div className="text-xs font-medium text-blue-200">
            <span className="font-mono-num">{selectedIds.length}</span> deal(s) selected
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Popover.Root>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  disabled={isBulkPending}
                  className="rounded border border-white/[0.12] bg-[#14171F] px-2.5 py-1 text-xs text-slate-200 hover:bg-white/[0.06] whitespace-nowrap"
                >
                  Reassign Owner
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  align="end"
                  sideOffset={6}
                  className="z-50 w-56 rounded-lg border border-white/[0.1] bg-[#14171F] p-3 shadow-xl space-y-2.5"
                >
                  <p className="text-xs text-slate-300">
                    Reassign <span className="font-mono-num font-semibold">{selectedIds.length}</span> selected deal(s) to:
                  </p>
                  <select
                    value={reassignOwner}
                    onChange={(e) => setReassignOwner(e.target.value)}
                    className="w-full rounded border border-white/[0.1] bg-[#0F1116] px-2 py-1.5 text-xs text-slate-100"
                  >
                    {OUTREACH_OWNERS.map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      await onBulkAction({
                        dealIds: selectedIds,
                        action: 'reassign_owner',
                        owner: reassignOwner,
                      });
                      setRowSelection({});
                    }}
                    className="w-full rounded bg-blue-600 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
                  >
                    Confirm Reassign
                  </button>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>

            <button
              type="button"
              disabled={isBulkPending}
              onClick={async () => {
                await onBulkAction({
                  dealIds: selectedIds,
                  action: 'log_followup',
                });
                setRowSelection({});
              }}
              className="rounded border border-white/[0.12] bg-[#14171F] px-2.5 py-1 text-xs text-slate-200 hover:bg-white/[0.06] whitespace-nowrap"
            >
              Log Follow-up Today
            </button>

            <button
              type="button"
              disabled={isBulkPending}
              onClick={() => setLostModalOpen(true)}
              className="rounded border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20 whitespace-nowrap"
            >
              Mark Lost...
            </button>

            <button
              type="button"
              onClick={() => setRowSelection({})}
              className="text-xs text-slate-400 hover:text-slate-200 px-2 py-1"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      {isLoading ? (
        <TableSkeleton rows={7} />
      ) : filteredData.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <p className="text-sm font-medium text-slate-200">No deals match your current filters</p>
          <p className="text-xs text-slate-400 mt-1">
            Clear active search or filter criteria to inspect the full sponsorship pipeline.
          </p>
          <button
            type="button"
            onClick={() => {
              setGlobalFilter('');
              setStageFilter('ALL');
              setStatusFilter('ALL');
              setOwnerFilter('ALL');
            }}
            className="mt-4 rounded-md border border-white/[0.1] px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.05]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="border-b border-white/[0.07] bg-[#13161E]">
                  {hg.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    return (
                      <th
                        key={header.id}
                        className="px-4 py-2.5 text-[11px] font-medium text-slate-400 select-none whitespace-nowrap"
                      >
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="inline-flex items-center gap-1 hover:text-slate-200 transition-colors"
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            <ArrowUpDown className="h-3 w-3 opacity-60" />
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className={`transition-colors hover:bg-white/[0.025] ${
                    row.getIsSelected() ? 'bg-blue-500/[0.05]' : ''
                  }`}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-3 align-middle">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {filteredData.length > 0 && (
        <div className="flex items-center justify-between px-5 py-3 border-t border-white/[0.07] text-xs text-slate-400">
          <div className="font-mono-num">
            Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()} ({filteredData.length} deals)
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className="inline-flex items-center gap-1 rounded border border-white/[0.08] px-2.5 py-1 text-xs text-slate-300 hover:bg-white/[0.05] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className="inline-flex items-center gap-1 rounded border border-white/[0.08] px-2.5 py-1 text-xs text-slate-300 hover:bg-white/[0.05] disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Confirm Modal for Bulk Mark Lost */}
      <ConfirmModal
        open={lostModalOpen}
        onOpenChange={setLostModalOpen}
        title={`Mark ${selectedIds.length} deal(s) as Lost`}
        description="SOP Section 6 prohibits deleting deals. Lost deals are retained in the dataset for conversion accuracy and recovery-plan re-opening. Paid deals are skipped."
        confirmLabel={`Mark ${selectedIds.length} Lost`}
        destructive
        isPending={isBulkPending}
        onConfirm={async () => {
          await onBulkAction({
            dealIds: selectedIds,
            action: 'mark_lost',
            lostReason: bulkLostReason,
          });
          setRowSelection({});
        }}
      >
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Reason Code (SOP Appendix F.2)
          </label>
          <select
            value={bulkLostReason}
            onChange={(e) => setBulkLostReason(e.target.value as LostReason)}
            className="w-full rounded-md border border-white/[0.1] bg-[#0F1116] px-3 py-2 text-xs text-slate-100"
          >
            {LOST_REASONS.map((r) => (
              <option key={r} value={r}>
                {r.replace('_', ' ')}
              </option>
            ))}
          </select>
        </div>
      </ConfirmModal>
    </section>
  );
}
