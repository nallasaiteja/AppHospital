import React, { useEffect, useState } from 'react';
import { Shield, FileText, Save, CheckCircle2 } from 'lucide-react';
import api from '../../services/api';

export const NABHSecurityAndTemplatesPanel: React.FC = () => {
  const [policy, setPolicy] = useState<any>(null);
  const [templates, setTemplates] = useState<any[]>([]);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [savingTplId, setSavingTplId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      api.get('/core/security-policy/').catch(() => ({ data: null })),
      api.get('/core/clinical-templates/').catch(() => ({ data: [] })),
    ]).then(([polRes, tplRes]) => {
      if (polRes.data) setPolicy(polRes.data);
      setTemplates(Array.isArray(tplRes.data) ? tplRes.data : tplRes.data?.results || []);
    });
  }, []);

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policy) return;
    setSavingPolicy(true);
    setStatusMsg(null);
    try {
      const res = await api.patch('/core/security-policy/', {
        min_password_length: Number(policy.min_password_length),
        require_uppercase: Boolean(policy.require_uppercase),
        require_number: Boolean(policy.require_number),
        require_special_char: Boolean(policy.require_special_char),
        password_expiry_days: Number(policy.password_expiry_days),
        auto_screen_lock_enabled: Boolean(policy.auto_screen_lock_enabled),
        auto_screen_lock_minutes: Number(policy.auto_screen_lock_minutes),
        lockout_enabled: Boolean(policy.lockout_enabled),
        max_failed_login_attempts: Number(policy.max_failed_login_attempts),
        lockout_duration_minutes: Number(policy.lockout_duration_minutes),
      });
      setPolicy(res.data);
      setStatusMsg('Hospital Security Policy (Password, Auto Screen Lock & Login Lockout) saved.');
    } catch {
      setStatusMsg('Only Hospital Admin or Super Admin can modify security policy.');
    } finally {
      setSavingPolicy(false);
    }
  };

  const toggleTemplateField = (tplId: string, fieldKey: string, prop: 'mandatory' | 'editable') => {
    setTemplates((prev) =>
      prev.map((t) => {
        if (t.id !== tplId) return t;
        return {
          ...t,
          fields_config: (t.fields_config || []).map((f: any) =>
            f.key === fieldKey ? { ...f, [prop]: !f[prop] } : f
          ),
        };
      })
    );
  };

  const saveTemplate = async (tpl: any) => {
    setSavingTplId(tpl.id);
    setStatusMsg(null);
    try {
      await api.patch(`/core/clinical-templates/${tpl.id}/`, {
        fields_config: tpl.fields_config,
      });
      setStatusMsg(`Saved field configuration for "${tpl.name}".`);
    } catch {
      setStatusMsg(`Failed to save template "${tpl.name}".`);
    } finally {
      setSavingTplId(null);
    }
  };

  return (
    <div className="space-y-6 mt-6">
      {statusMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Security Policy Card (NABH DOM.4a / DOM.4b / DOM.4c) */}
      {policy && (
        <form onSubmit={handleSavePolicy} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-cyan-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Security Policy: Password Rules, Auto Screen Lock & Account Lockout</h3>
                <p className="text-xs text-slate-500">Configurable hospital-wide access security controls (NABH DOM.4a / 4b / 4c)</p>
              </div>
            </div>
            <button
              type="submit"
              disabled={savingPolicy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-semibold disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" /> {savingPolicy ? 'Saving...' : 'Save Policy'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-slate-800">Password Policy</div>
              <label className="flex items-center justify-between">
                <span>Min Length</span>
                <input type="number" min={8} max={32} value={policy.min_password_length} onChange={(e) => setPolicy({ ...policy, min_password_length: Number(e.target.value) })} className="w-16 px-2 py-1 rounded border border-slate-300 bg-white" />
              </label>
              <label className="flex items-center justify-between">
                <span>Expiry (days)</span>
                <input type="number" min={30} max={365} value={policy.password_expiry_days} onChange={(e) => setPolicy({ ...policy, password_expiry_days: Number(e.target.value) })} className="w-16 px-2 py-1 rounded border border-slate-300 bg-white" />
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={policy.require_special_char} onChange={(e) => setPolicy({ ...policy, require_special_char: e.target.checked })} />
                <span>Require uppercase, number & symbol</span>
              </label>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-slate-800">Auto Screen Lock</div>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={policy.auto_screen_lock_enabled} onChange={(e) => setPolicy({ ...policy, auto_screen_lock_enabled: e.target.checked })} />
                <span>Enable automatic idle lock</span>
              </label>
              <label className="flex items-center justify-between">
                <span>Idle Timeout (mins)</span>
                <input type="number" min={1} max={120} value={policy.auto_screen_lock_minutes} onChange={(e) => setPolicy({ ...policy, auto_screen_lock_minutes: Number(e.target.value) })} className="w-16 px-2 py-1 rounded border border-slate-300 bg-white" />
              </label>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-slate-800">Failed-Login Lockout</div>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={policy.lockout_enabled} onChange={(e) => setPolicy({ ...policy, lockout_enabled: e.target.checked })} />
                <span>Lock account on repeated failures</span>
              </label>
              <label className="flex items-center justify-between">
                <span>Max Failed Attempts</span>
                <input type="number" min={3} max={15} value={policy.max_failed_login_attempts} onChange={(e) => setPolicy({ ...policy, max_failed_login_attempts: Number(e.target.value) })} className="w-16 px-2 py-1 rounded border border-slate-300 bg-white" />
              </label>
              <label className="flex items-center justify-between">
                <span>Lockout Duration (mins)</span>
                <input type="number" min={5} max={240} value={policy.lockout_duration_minutes} onChange={(e) => setPolicy({ ...policy, lockout_duration_minutes: Number(e.target.value) })} className="w-16 px-2 py-1 rounded border border-slate-300 bg-white" />
              </label>
            </div>
          </div>
        </form>
      )}

      {/* Configurable Form Templates (NABH AAC.1a / AAC.5b) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <FileText className="w-5 h-5 text-cyan-600" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">Configurable Registration & Clinical Form Templates (NABH AAC.1a / AAC.5b)</h3>
            <p className="text-xs text-slate-500">Designate mandatory vs. optional and editable vs. non-editable fields across hospital forms.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {templates.map((tpl) => (
            <div key={tpl.id} className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase text-cyan-700 bg-cyan-50 border border-cyan-200 px-2 py-0.5 rounded-full">
                    {tpl.template_type}
                  </span>
                  <h4 className="text-xs font-bold text-slate-900 mt-1">{tpl.name}</h4>
                </div>
                <button
                  type="button"
                  onClick={() => saveTemplate(tpl)}
                  disabled={savingTplId === tpl.id}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-[11px] font-semibold"
                >
                  {savingTplId === tpl.id ? 'Saving...' : 'Save'}
                </button>
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {(tpl.fields_config || []).map((f: any) => (
                  <div key={f.key} className="flex items-center justify-between text-xs bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                    <span className="font-medium text-slate-700">{f.label}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleTemplateField(tpl.id, f.key, 'mandatory')}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          f.mandatory ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {f.mandatory ? 'Mandatory *' : 'Optional'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleTemplateField(tpl.id, f.key, 'editable')}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          f.editable ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {f.editable ? 'Editable' : 'Locked'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
