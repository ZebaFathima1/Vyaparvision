import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ArrowRight, Store, Globe, Package, Sparkles } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAppStore } from '../store/useAppStore';
import { generateId, SAMPLE_INVOICE_VV028 } from '../lib/businessEngine';
import type { SupportedLanguage } from '../i18n';

export function OnboardingPage() {
  const navigate = useNavigate();
  const {
    authMode,
    user,
    workspace,
    updateBusiness,
    createCloudBusiness,
    confirmInvoice,
    resetDemoWorkspace,
    enterDemoWorkspace,
    setLanguage,
    pushToast,
  } = useAppStore();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);

  const [ownerName, setOwnerName] = useState(user?.fullName || 'Siri Reddy');
  const [shopName, setShopName] = useState(workspace.business.name);
  const [category, setCategory] = useState(workspace.business.category);
  const [phone, setPhone] = useState(workspace.business.phone || '');
  const [city, setCity] = useState(workspace.business.city || 'Hyderabad');
  const [stateName, setStateName] = useState(workspace.business.state || 'Telangana');
  const [pinCode, setPinCode] = useState(workspace.business.pinCode || '500032');
  const [gst, setGst] = useState(workspace.business.gstNumber || '');
  const [prefLang, setPrefLang] = useState<SupportedLanguage>(workspace.business.preferredLanguage);
  const [bizType, setBizType] = useState<'retail' | 'wholesale' | 'mixed'>('retail');
  const [setupChoice, setSetupChoice] = useState<'demo' | 'empty' | 'scan' | 'manual'>('demo');

  const steps = [
    { num: 1, title: 'Business Profile', icon: Store },
    { num: 2, title: 'Personalisation', icon: Globe },
    { num: 3, title: 'Inventory Setup', icon: Package },
    { num: 4, title: 'Ready', icon: Sparkles },
  ];

  const handleFinish = async () => {
    setSaving(true);
    try {
      setLanguage(prefLang);
      if (authMode === 'supabase') {
        await createCloudBusiness({
          name: shopName.trim() || 'My Kirana Store',
          category,
          businessType: bizType,
          phone: phone || undefined,
          city: city || undefined,
          state: stateName || undefined,
          pinCode: pinCode || undefined,
          gstNumber: gst || undefined,
          preferredLanguage: prefLang,
        });
        if (setupChoice === 'demo') {
          await confirmInvoice({
            supplierName: SAMPLE_INVOICE_VV028.supplierName,
            invoiceNumber: SAMPLE_INVOICE_VV028.invoiceNumber,
            invoiceDate: SAMPLE_INVOICE_VV028.invoiceDate,
            items: SAMPLE_INVOICE_VV028.items,
            discountPaise: 0,
            taxPaise: 0,
            source: 'sample_demo',
            idempotencyKey: `onboarding-vv028-${generateId('k')}`,
          });
        }
      } else {
        enterDemoWorkspace(setupChoice === 'demo');
        if (setupChoice === 'empty') resetDemoWorkspace(false);
        if (setupChoice === 'demo') resetDemoWorkspace(true);
        updateBusiness({
          name: shopName.trim() || 'My Kirana Store',
          category,
          phone,
          city,
          state: stateName,
          pinCode,
          gstNumber: gst || undefined,
          preferredLanguage: prefLang,
          businessType: bizType,
          onboardingCompleted: true,
        });
      }
      pushToast({ variant: 'success', title: `Welcome to VyaparVision AI, ${ownerName}!` });
      if (setupChoice === 'scan') navigate('/scanner');
      else if (setupChoice === 'manual') navigate('/inventory');
      else navigate('/dashboard');
    } catch (err: any) {
      pushToast({ variant: 'error', title: 'Setup failed', description: err?.message || 'Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F2] dark:bg-[#0B1613] py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <BrandLogo />
          <span className="text-xs font-medium text-[#64748B]">Step {step} of 4</span>
        </div>

        {/* Progress Bar */}
        <div className="grid grid-cols-4 gap-2">
          {steps.map((s) => (
            <div key={s.num} className="space-y-1.5">
              <div className={`h-1.5 rounded-full ${step >= s.num ? 'bg-[#059669]' : 'bg-[#DDE3D8] dark:bg-[#243D35]'}`} />
              <p className={`text-[10px] sm:text-[11px] font-medium truncate ${step === s.num ? 'text-[#073C32] dark:text-[#D8F69B]' : 'text-[#64748B]'}`}>
                {s.title}
              </p>
            </div>
          ))}
        </div>

        <div className="bg-white dark:bg-[#13241F] border border-[#E5E7EB] dark:border-[#243D35] rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm">
          {step === 1 && (
            <div className="space-y-4">
              <h1 className="font-display font-bold text-2xl">Tell us about your shop</h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Owner name</label>
                  <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Shop name</label>
                  <input value={shopName} onChange={(e) => setShopName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Business category</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-white dark:bg-[#13241F] text-sm">
                    <option>Kirana &amp; General Store</option>
                    <option>Supermarket / Mini-Mart</option>
                    <option>Wholesale Distributor</option>
                    <option>Medical / Pharmacy</option>
                    <option>Stationery &amp; Retail</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Phone number</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">City</label>
                  <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">State</label>
                  <input value={stateName} onChange={(e) => setStateName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">PIN code</label>
                  <input value={pinCode} onChange={(e) => setPinCode(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">GST number (optional)</label>
                  <input value={gst} onChange={(e) => setGst(e.target.value)} placeholder="36AAACD1234F1Z5" className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#243D35] bg-transparent text-sm" />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h1 className="font-display font-bold text-2xl">Personalise your workspace</h1>
              <div>
                <label className="block text-xs font-semibold mb-2">Preferred language</label>
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  {([
                    { code: 'en', label: 'English' },
                    { code: 'te', label: 'తెలుగు' },
                    { code: 'hi', label: 'हिन्दी' },
                  ] as const).map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => setPrefLang(l.code)}
                      className={`py-2.5 sm:py-3 rounded-xl border text-xs sm:text-sm font-semibold transition-colors ${
                        prefLang === l.code
                          ? 'border-[#059669] bg-[#D1FAE5] text-[#073C32]'
                          : 'border-[#E5E7EB] dark:border-[#243D35] hover:border-[#059669]'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-2">Business type</label>
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  {(['retail', 'wholesale', 'mixed'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setBizType(t)}
                      className={`py-2.5 rounded-xl border text-xs sm:text-sm font-semibold capitalize ${
                        bizType === t
                          ? 'border-[#059669] bg-[#D1FAE5] text-[#073C32]'
                          : 'border-[#E5E7EB] dark:border-[#243D35]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-xs text-[#64748B]">Currency is set to INR (₹) · Timezone: Asia/Kolkata (IST)</p>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h1 className="font-display font-bold text-2xl">Choose how to set up inventory</h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { id: 'demo', title: 'Explore isolated demo data', desc: 'Loads sample invoice VV-028 (Rice, Biscuits, Oil = ₹2,680).' },
                  { id: 'empty', title: 'Start with empty inventory', desc: 'Clean slate ready for your own real products.' },
                  { id: 'scan', title: 'Scan first purchase invoice', desc: 'Upload a bill JPG/PNG/PDF right after setup.' },
                  { id: 'manual', title: 'Add products manually', desc: 'Open Inventory to enter SKU, cost & stock.' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSetupChoice(opt.id as any)}
                    className={`p-4 rounded-xl border text-left transition-colors ${
                      setupChoice === opt.id
                        ? 'border-[#059669] bg-[#D1FAE5]/50 dark:bg-[#0D3D31]'
                        : 'border-[#E5E7EB] dark:border-[#243D35] hover:border-[#059669]'
                    }`}
                  >
                    <p className="font-semibold text-sm">{opt.title}</p>
                    <p className="text-xs text-[#64748B] mt-1">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="text-center py-4 space-y-3">
              <div className="h-14 w-14 rounded-full bg-[#D1FAE5] text-[#059669] flex items-center justify-center mx-auto">
                <Check className="h-7 w-7" />
              </div>
              <h1 className="font-display font-bold text-2xl">Namaste, {ownerName}!</h1>
              <p className="text-sm text-[#64748B] max-w-md mx-auto">
                <strong>{shopName}</strong> is configured in {prefLang === 'en' ? 'English' : prefLang === 'te' ? 'Telugu' : 'Hindi'}.
                Click below to open your workspace.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-[#E5E7EB] dark:border-[#243D35]">
            <button
              type="button"
              onClick={() => (step > 1 ? setStep(step - 1) : navigate('/'))}
              className="px-4 py-2 rounded-lg text-sm font-medium text-[#64748B] hover:text-[#102D25]"
            >
              {step === 1 ? 'Back' : 'Previous'}
            </button>
            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep(step + 1)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#073C32] text-white text-sm font-semibold hover:bg-[#059669]"
              >
                <span>Continue</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleFinish()}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#059669] text-white text-sm font-semibold hover:bg-[#073C32] disabled:opacity-60"
              >
                <span>{saving ? 'Creating workspace...' : 'Open Dashboard'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
