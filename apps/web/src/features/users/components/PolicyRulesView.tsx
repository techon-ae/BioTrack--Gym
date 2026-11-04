import React, { useState, useEffect } from "react";
import {
  Sliders,
  Clock,
  Timer,
  AlertTriangle,
  Save,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import {
  Card,
  Button,
  Badge,
  Input,
  Select,
  Switch,
  toast,
} from "@biometric/ui";
import { type PolicyRuleSetConfig } from "@biometric/shared";
import { usersApi } from "../services/users.service";

export const PolicyRulesView: React.FC = () => {
  const [rules, setRules] = useState<PolicyRuleSetConfig>({
    name: "Global Company Attendance Policy",
    scope: "GLOBAL",
    gracePeriodMinutes: 15,
    halfDayLateMinutes: 120,
    fullDayLateMinutes: 240,
    earlyLeaveMinutes: 60,
    missingCheckoutResult: "INCOMPLETE",
    overtimeMode: "APPROVAL",
    weekendOtEnabled: true,
    holidayOtEnabled: true,
    isActive: true,
  });

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [hasChanges, setHasChanges] = useState<boolean>(false);

  useEffect(() => {
    loadRules();
  }, []);

  const loadRules = async () => {
    setIsLoading(true);
    try {
      const data = await usersApi.getPolicyRules();
      setRules(data);
      setHasChanges(false);
    } catch {
      // Use defaults
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = <K extends keyof PolicyRuleSetConfig>(key: K, value: PolicyRuleSetConfig[K]) => {
    setRules((prev) => ({
      ...prev,
      [key]: value,
    }));
    setHasChanges(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const updated = await usersApi.updatePolicyRules(rules);
      setRules(updated);
      setHasChanges(false);
      toast.success("Company attendance policy rules saved successfully");
    } catch (err: any) {
      toast.error(err.message || "Failed to save policy rules");
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setRules({
      name: "Global Company Attendance Policy",
      scope: "GLOBAL",
      gracePeriodMinutes: 15,
      halfDayLateMinutes: 120,
      fullDayLateMinutes: 240,
      earlyLeaveMinutes: 60,
      missingCheckoutResult: "INCOMPLETE",
      overtimeMode: "APPROVAL",
      weekendOtEnabled: true,
      holidayOtEnabled: true,
      isActive: true,
    });
    setHasChanges(true);
    toast.info("Restored standard policy defaults. Click 'Save Policy' to apply.");
  };

  return (
    <div className="space-y-6">
      {/* 1. Policy Rules Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs">
        <div className="flex items-center gap-2.5">
          <span className="p-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 shrink-0">
            <Sliders className="w-5 h-5 text-blue-600" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 leading-tight">
                Global Attendance Policy Engine
              </h3>
              <Badge variant="info" className="text-[10px]">
                Area G Engine
              </Badge>
            </div>
            <p className="text-xs text-slate-500 leading-snug mt-0.5">
              Company-wide grace periods, late arrival deduction thresholds, and overtime modes.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-end sm:self-auto">
          {hasChanges && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md animate-pulse">
              Unsaved policy edits
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleResetDefaults}
            className="text-xs gap-1.5 text-slate-700 border-slate-300"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSave}
            isLoading={isSaving}
            className="text-xs gap-1.5 shadow-xs"
          >
            <Save className="w-3.5 h-3.5" />
            Save Policy Rules
          </Button>
        </div>
      </div>

      {/* 2. Rule Configuration Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Card 1: Late Arrival Rules */}
        <Card className="p-5 bg-white border border-slate-200/90 rounded-2xl shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Late Arrival & Grace Period</h3>
              <p className="text-xs text-slate-500">Thresholds before marking tardy or absent</p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Grace Period Buffer (Minutes)
              </label>
              <Input
                type="number"
                min={0}
                max={60}
                value={rules.gracePeriodMinutes}
                onChange={(e) => handleChange("gracePeriodMinutes", Number(e.target.value))}
                className="h-9 text-xs"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Punches within this window after shift start are counted on-time.
              </span>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Half-Day Late Threshold (Minutes)
              </label>
              <Input
                type="number"
                min={30}
                max={300}
                value={rules.halfDayLateMinutes}
                onChange={(e) => handleChange("halfDayLateMinutes", Number(e.target.value))}
                className="h-9 text-xs"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Exceeding this delay marks shift as Half-Day Present.
              </span>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Full-Day Absence Threshold (Minutes)
              </label>
              <Input
                type="number"
                min={60}
                max={480}
                value={rules.fullDayLateMinutes}
                onChange={(e) => handleChange("fullDayLateMinutes", Number(e.target.value))}
                className="h-9 text-xs"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Exceeding this delay automatically marks shift as Absent.
              </span>
            </div>
          </div>
        </Card>

        {/* Card 2: Early Departure Rules */}
        <Card className="p-5 bg-white border border-slate-200/90 rounded-2xl shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Timer className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Early Departure Policy</h3>
              <p className="text-xs text-slate-500">Leaving work before shift end time</p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Early Leave Half-Day Threshold (Minutes)
              </label>
              <Input
                type="number"
                min={15}
                max={240}
                value={rules.earlyLeaveMinutes}
                onChange={(e) => handleChange("earlyLeaveMinutes", Number(e.target.value))}
                className="h-9 text-xs"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Leaving more than this many minutes before shift conclusion triggers Half-Day deduction.
              </span>
            </div>

            <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100 text-slate-700">
              <span className="font-bold text-blue-900 block mb-1">BioTime Cloud Rule Alignment:</span>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Employees departing early without prior approved leave or supervisor permission ticket will have their muster record flagged as <code>EARLY_LEAVE</code> in daily attendance rolls.
              </p>
            </div>
          </div>
        </Card>

        {/* Card 3: Missing Punch Resolution */}
        <Card className="p-5 bg-white border border-slate-200/90 rounded-2xl shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Missing Checkout Handling</h3>
              <p className="text-xs text-slate-500">When an employee checks in but fails to check out</p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Automated System Result
              </label>
              <Select
                value={rules.missingCheckoutResult}
                onChange={(e) => handleChange("missingCheckoutResult", e.target.value as any)}
                className="h-9 text-xs"
              >
                <option value="INCOMPLETE">INCOMPLETE (Flag for missing punch adjustment request)</option>
                <option value="ABSENT">ABSENT (Directly forfeit shift attendance)</option>
              </Select>
              <span className="text-[11px] text-slate-400 mt-1 block">
                Standard practice is <code>INCOMPLETE</code>, allowing staff to submit a punch correction workflow.
              </span>
            </div>
          </div>
        </Card>

        {/* Card 4: Overtime (OT) Mode */}
        <Card className="p-5 bg-white border border-slate-200/90 rounded-2xl shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Overtime (OT) Computation Mode</h3>
              <p className="text-xs text-slate-500">Rules governing extra work hour accrual</p>
            </div>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Overtime Calculation Engine
              </label>
              <Select
                value={rules.overtimeMode}
                onChange={(e) => handleChange("overtimeMode", e.target.value as any)}
                className="h-9 text-xs"
              >
                <option value="APPROVAL">APPROVAL (Requires manager sign-off before credit)</option>
                <option value="AUTO">AUTO (Automatically credit hours beyond shift duration)</option>
                <option value="DISABLED">DISABLED (Do not calculate or accrue overtime)</option>
              </Select>
            </div>

            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div>
                <span className="font-bold text-slate-800 block text-xs">Weekend Overtime</span>
                <span className="text-[11px] text-slate-400">Accrue OT on Saturday/Sunday shifts</span>
              </div>
              <Switch
                checked={rules.weekendOtEnabled}
                onCheckedChange={(val) => handleChange("weekendOtEnabled", val)}
              />
            </div>

            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div>
                <span className="font-bold text-slate-800 block text-xs">Holiday Overtime</span>
                <span className="text-[11px] text-slate-400">Accrue double OT on official gazetted holidays</span>
              </div>
              <Switch
                checked={rules.holidayOtEnabled}
                onCheckedChange={(val) => handleChange("holidayOtEnabled", val)}
              />
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};

