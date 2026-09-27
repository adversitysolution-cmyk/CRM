"use client";

import * as React from "react";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { adminCreateOrganization } from "@/actions/admin";
import { COMPANY_TYPES } from "@/lib/company-types";
import type { ActionResult } from "@/actions/auth";
import { Loader2, UserPlus } from "lucide-react";

const initialState: ActionResult<{
  organizationId: string;
  emailWarning?: string;
}> = { ok: false };

const PLANS = [
  { value: "BASIC", label: "Basic" },
  { value: "PRO", label: "Pro" },
  { value: "ENTERPRISE", label: "Enterprise" },
] as const;

export function NewClientForm({
  requestId,
  defaultOrganizationName,
  defaultOwnerName,
  defaultOwnerEmail,
}: {
  requestId?: string;
  defaultOrganizationName?: string;
  defaultOwnerName?: string;
  defaultOwnerEmail?: string;
} = {}) {
  const [state, formAction, pending] = useActionState(
    adminCreateOrganization,
    initialState,
  );
  const [timezone, setTimezone] = useState("UTC");
  const router = useRouter();

  useEffect(() => {
    try {
      setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    } catch {
      // keep UTC default
    }
  }, []);

  useEffect(() => {
    if (state.ok) {
      if (state.data?.emailWarning) {
        toast.warning(state.data.emailWarning, { duration: 15000 });
      } else {
        toast.success("Client onboarded — welcome email sent.");
      }
      router.push(`/admin/clients/${state.data?.organizationId}`);
    }
  }, [state, router]);

  return (
    <form
      action={formAction}
      className="space-y-4 rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs"
    >
      {requestId && <input type="hidden" name="requestId" value={requestId} />}
      {!state.ok && state.message && (
        <Alert
          variant="destructive"
          className="border-rose-200 bg-rose-50 text-rose-800 text-xs"
        >
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-1.5">
        <Label
          htmlFor="organizationName"
          className="text-xs font-semibold text-neutral-800"
        >
          Company or agency name
        </Label>
        <Input
          id="organizationName"
          name="organizationName"
          placeholder="e.g. Arete Manufacturing"
          defaultValue={defaultOrganizationName}
          minLength={2}
          maxLength={80}
          required
          className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
        />
        {!state.ok && state.fieldErrors?.organizationName && (
          <p className="text-xs text-rose-600 font-medium">
            {state.fieldErrors.organizationName[0]}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label
            htmlFor="companyType"
            className="text-xs font-semibold text-neutral-800"
          >
            Industry
          </Label>
          <Select name="companyType" defaultValue={COMPANY_TYPES[0]}>
            <SelectTrigger
              id="companyType"
              className="h-10 w-full rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
            >
              <SelectValue placeholder="Select industry" />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-[#E2DFD8] bg-white shadow-md">
              {COMPANY_TYPES.map((type) => (
                <SelectItem
                  key={type}
                  value={type}
                  className="text-xs text-neutral-800 focus:bg-neutral-100"
                >
                  {type}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="plan"
            className="text-xs font-semibold text-neutral-800"
          >
            Plan
          </Label>
          <Select name="plan" defaultValue="BASIC">
            <SelectTrigger
              id="plan"
              className="h-10 w-full rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
            >
              <SelectValue placeholder="Select plan" />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-[#E2DFD8] bg-white shadow-md">
              {PLANS.map((p) => (
                <SelectItem
                  key={p.value}
                  value={p.value}
                  className="text-xs text-neutral-800 focus:bg-neutral-100"
                >
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label
            htmlFor="subscriptionAmount"
            className="text-xs font-semibold text-neutral-800"
          >
            Agreed subscription amount (₹)
          </Label>
          <Input
            id="subscriptionAmount"
            name="subscriptionAmount"
            type="number"
            min="1"
            step="0.01"
            required
            placeholder="25000"
            className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900"
          />
        </div>
        <div className="space-y-1.5">
          <Label
            htmlFor="subscriptionDays"
            className="text-xs font-semibold text-neutral-800"
          >
            Subscription duration (days)
          </Label>
          <Input
            id="subscriptionDays"
            name="subscriptionDays"
            type="number"
            min="1"
            max="730"
            defaultValue="365"
            required
            className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label
          htmlFor="timezone"
          className="text-xs font-semibold text-neutral-800"
        >
          Time zone
        </Label>
        <Input
          id="timezone"
          name="timezone"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          required
          className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm font-mono text-neutral-900 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
        />
      </div>

      <div className="pt-2 border-t border-[#ECE9E2]" />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label
            htmlFor="ownerName"
            className="text-xs font-semibold text-neutral-800"
          >
            Owner&apos;s name
          </Label>
          <Input
            id="ownerName"
            name="ownerName"
            placeholder="Full name"
            defaultValue={defaultOwnerName}
            required
            className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
          />
          {!state.ok && state.fieldErrors?.ownerName && (
            <p className="text-xs text-rose-600 font-medium">
              {state.fieldErrors.ownerName[0]}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="ownerEmail"
            className="text-xs font-semibold text-neutral-800"
          >
            Owner&apos;s email
          </Label>
          <Input
            id="ownerEmail"
            name="ownerEmail"
            type="email"
            placeholder="owner@company.com"
            defaultValue={defaultOwnerEmail}
            required
            className="h-10 rounded-xl border-[#D8D5CD] bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
          />
          {!state.ok && state.fieldErrors?.ownerEmail && (
            <p className="text-xs text-rose-600 font-medium">
              {state.fieldErrors.ownerEmail[0]}
            </p>
          )}
        </div>
      </div>

      <Button
        type="submit"
        disabled={pending}
        className="w-full h-10 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-medium text-sm shadow-2xs transition-colors"
      >
        {pending ? (
          <span className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin" />
            Onboarding…
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <UserPlus className="size-4" />
            Create workspace and email credentials
          </span>
        )}
      </Button>
    </form>
  );
}
