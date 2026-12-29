import React, { useEffect, useState } from 'react';
import { PackagePlus, RefreshCw, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { pharmacyService, authService } from '../../services/api';
import { parseApiError } from '../../utils/errorHandler';
import { Modal } from '../common/Modal';
import { Input } from '../common/Input';
import { Select } from '../common/Select';
import { Badge } from '../common/Badge';
import { AlertBanner } from '../common/AlertBanner';
import { useBranch } from '../../context/BranchContext';

interface WardStockRequestButtonProps {
  defaultWard?: string;
  className?: string;
}

export const WardStockRequestButton: React.FC<WardStockRequestButtonProps> = ({
  defaultWard = 'General Ward',
  className,
}) => {
  const { currentBranch } = useBranch();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [items, setItems] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [myRequests, setMyRequests] = useState<any[]>([]);

  const [medicineId, setMedicineId] = useState('');
  const [quantity, setQuantity] = useState('5');
  const [ward, setWard] = useState(defaultWard);
  const [urgency, setUrgency] = useState<'ROUTINE' | 'URGENT' | 'STAT'>('ROUTINE');
  const [patientId, setPatientId] = useState('');
  const [notes, setNotes] = useState('');

  const loadModalData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [hubRes, reqRes, patRes] = await Promise.all([
        pharmacyService.getInventoryHubSummary({ branch_id: currentBranch?.id }).catch(() => ({ stock_items: [] })),
        pharmacyService.getWardStockRequests({ mine: 'true', branch_id: currentBranch?.id }).catch(() => []),
        authService.getPatients().catch(() => []),
      ]);
      const stockList = hubRes?.stock_items || [];
      setItems(stockList);
      setMyRequests(Array.isArray(reqRes) ? reqRes : []);
      setPatients(Array.isArray(patRes) ? patRes : (patRes as any)?.results || []);
      if (!medicineId && stockList.length > 0) {
        setMedicineId(stockList[0].id);
      }
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadModalData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!medicineId || Number(quantity) <= 0) {
      setError('Please select an Item and enter a valid quantity.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await pharmacyService.createWardStockRequest({
        medicine_id: medicineId,
        quantity_requested: Number(quantity),
        ward_or_department: ward.trim() || defaultWard,
        urgency,
        patient_id: patientId || undefined,
        notes: notes.trim(),
        branch_id: currentBranch?.id,
      });
      setSuccess(res.message || 'Request sent to Inventory Manager.');
      setQuantity('5');
      setNotes('');
      await loadModalData();
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          className ||
          'px-3.5 py-2.5 rounded-xl bg-cyan-50 border border-cyan-300 hover:bg-cyan-100 text-cyan-800 font-bold text-xs flex items-center gap-2 transition shadow-xs shrink-0'
        }
        title="Request medicines, consumables or supplies directly from Hospital Inventory"
      >
        <PackagePlus className="w-4 h-4 text-cyan-700" />
        <span>Request Stock / Supplies</span>
      </button>

      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Request Stock / Supplies from Hospital Inventory"
        size="lg"
      >
        <div className="space-y-4">
          {error && <AlertBanner type="error" message={error} onClose={() => setError(null)} />}
          {success && <AlertBanner type="success" message={success} onClose={() => setSuccess(null)} />}

          <form onSubmit={handleSubmit} className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Medicine / Consumable Item *"
                value={medicineId}
                onChange={(e) => setMedicineId(e.target.value)}
                required
                options={[
                  { value: '', label: '-- Select Item --' },
                  ...items.map((it) => ({
                    value: it.id,
                    label: `${it.brand_name} (In Stock: ${it.total_stock})`,
                  })),
                ]}
              />
              <Input
                label="Quantity Needed *"
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
              <Input
                label="Ward / Department *"
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                placeholder="e.g. ICU Ward, OT-1, OPD Clinic"
                required
              />
              <Select
                label="Urgency"
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as any)}
                options={[
                  { value: 'ROUTINE', label: 'Routine' },
                  { value: 'URGENT', label: 'Urgent' },
                  { value: 'STAT', label: 'STAT (Immediate / Emergency)' },
                ]}
              />
              <Select
                label="For Specific Patient (Optional — Auto-bills IPD)"
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                options={[
                  { value: '', label: '-- General Ward / Clinic Use --' },
                  ...patients.map((pt: any) => ({
                    value: pt.id,
                    label: `${pt.full_name || pt.user_profile?.full_name || 'Patient'} (${pt.medical_record_number})`,
                  })),
                ]}
              />
              <Input
                label="Notes (Optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Needed for morning rounds / procedure"
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {submitting ? 'Sending...' : 'Send Request to Inventory Manager'}
              </button>
            </div>
          </form>

          {/* My Submitted Requests Status */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                My Submitted Requests ({myRequests.length})
              </h4>
              <button
                type="button"
                onClick={loadModalData}
                className="text-xs text-cyan-700 hover:underline flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>
            <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
              {myRequests.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  No stock requests submitted yet.
                </div>
              ) : (
                myRequests.map((r) => (
                  <div key={r.id} className="p-3 flex items-center justify-between gap-2 text-xs bg-white">
                    <div>
                      <div className="font-bold text-slate-900">
                        {r.item_name} × {r.quantity_requested}{' '}
                        <span className="font-mono text-[10px] text-slate-400">({r.request_number})</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {r.ward_or_department} • {r.created_at}
                        {r.patient_name ? ` • Patient: ${r.patient_name}` : ''}
                      </div>
                      {r.issue_reference && (
                        <div className="text-[10px] text-emerald-700 font-semibold">
                          Issued Ref: {r.issue_reference} (by {r.processed_by_name})
                        </div>
                      )}
                      {r.rejection_reason && (
                        <div className="text-[10px] text-rose-700 font-semibold">
                          Reason: {r.rejection_reason}
                        </div>
                      )}
                    </div>
                    <Badge
                      variant={
                        r.status === 'ISSUED' ? 'success' : r.status === 'REJECTED' ? 'danger' : 'warning'
                      }
                    >
                      {r.status === 'ISSUED' && <CheckCircle2 className="w-3 h-3 inline mr-1" />}
                      {r.status === 'PENDING' && <Clock className="w-3 h-3 inline mr-1" />}
                      {r.status === 'REJECTED' && <XCircle className="w-3 h-3 inline mr-1" />}
                      {r.status}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </Modal>
    </>
  );
};
