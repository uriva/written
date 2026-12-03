"use client";

import React, { useState } from "react";
import { useIdentity } from "@/lib/useIdentity";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Key,
  Copy,
  Check,
  RefreshCw,
  Upload,
  Webhook,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { CRYPTO_ALGORITHM, CRYPTO_VERSION, formatShortKey } from "@/lib/crypto";
import { WebhooksPanel } from "@/components/WebhooksPanel";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  const { keypair, generateNewKey, importPrivateKey } = useIdentity();

  const [copiedKeyId, setCopiedKeyId] = useState(false);
  const [copiedPubkey, setCopiedPubkey] = useState(false);
  const [copiedPrivkey, setCopiedPrivkey] = useState(false);

  // Import form state
  const [importKeyText, setImportKeyText] = useState("");
  const [showImportForm, setShowImportForm] = useState(false);

  const handleCopyKeyId = () => {
    if (!keypair?.keyId) return;
    navigator.clipboard.writeText(keypair.keyId);
    setCopiedKeyId(true);
    toast.success("Key ID copied");
    setTimeout(() => setCopiedKeyId(false), 2000);
  };

  const handleCopyPubkey = () => {
    if (!keypair?.publicKey) return;
    navigator.clipboard.writeText(keypair.publicKey);
    setCopiedPubkey(true);
    toast.success("Hybrid public key copied");
    setTimeout(() => setCopiedPubkey(false), 2000);
  };

  const handleCopyPrivkey = () => {
    if (!keypair?.privateKey) return;
    navigator.clipboard.writeText(keypair.privateKey);
    setCopiedPrivkey(true);
    toast.success("Secret key copied");
    setTimeout(() => setCopiedPrivkey(false), 2000);
  };

  const handleGenerateNew = () => {
    if (confirm("Generate a new hybrid post-quantum keypair?")) {
      generateNewKey();
    }
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importKeyText.trim()) return;
    const ok = importPrivateKey(importKeyText.trim());
    if (ok) {
      setImportKeyText("");
      setShowImportForm(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-none p-6 text-black dark:text-white">
        <DialogHeader>
          <DialogTitle className="font-mono text-base font-bold flex items-center gap-2">
            <Key className="w-4 h-4" />
            <span>Settings</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 pt-2">
          {/* Active Keypair Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-neutral-100 dark:border-neutral-900 pb-1.5">
              <span className="font-mono text-xs font-bold uppercase text-neutral-500 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  Keypair ({CRYPTO_VERSION} · {CRYPTO_ALGORITHM})
                </span>
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleGenerateNew}
                  className="h-6 px-2 font-mono text-[11px] rounded-none hover:bg-neutral-100 dark:hover:bg-neutral-900"
                >
                  <RefreshCw className="w-3 h-3 mr-1" />
                  New Key
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowImportForm(!showImportForm)}
                  className="h-6 px-2 font-mono text-[11px] rounded-none hover:bg-neutral-100 dark:hover:bg-neutral-900"
                >
                  <Upload className="w-3 h-3 mr-1" />
                  Import
                </Button>
              </div>
            </div>

            {/* Key ID (compact fingerprint for mentions & profile URLs) */}
            <div className="flex items-center justify-between gap-3 p-3 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-sm">
              <div className="min-w-0">
                <span className="font-medium text-black dark:text-white">Key ID</span>
                <p className="text-xs text-neutral-500">
                  Compact handle for @mentions &amp; profile URLs
                </p>
                {keypair?.keyId && (
                  <p className="font-mono text-[11px] text-neutral-400 mt-0.5 truncate">
                    {formatShortKey(keypair.keyId)}
                  </p>
                )}
              </div>
              <button
                onClick={handleCopyKeyId}
                className="text-xs border border-neutral-300 dark:border-neutral-700 px-2.5 py-1 hover:border-black dark:hover:border-white transition-colors flex items-center gap-1 font-medium shrink-0"
              >
                {copiedKeyId ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedKeyId ? "Copied" : "Copy ID"}</span>
              </button>
            </div>

            {/* Full Hybrid Public Key */}
            <div className="flex items-center justify-between gap-3 p-3 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-sm">
              <div>
                <span className="font-medium text-black dark:text-white">
                  Hybrid Public Key
                </span>
                <p className="text-xs text-neutral-500">
                  Full Ed25519 + ML-DSA-65 verification key (pq1:pk:…)
                </p>
              </div>
              <button
                onClick={handleCopyPubkey}
                className="text-xs border border-neutral-300 dark:border-neutral-700 px-2.5 py-1 hover:border-black dark:hover:border-white transition-colors flex items-center gap-1 font-medium shrink-0"
              >
                {copiedPubkey ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedPubkey ? "Copied" : "Copy Key"}</span>
              </button>
            </div>

            {/* Secret Key */}
            <div className="flex items-center justify-between gap-3 p-3 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-sm">
              <div>
                <span className="font-medium text-black dark:text-white">Secret Key</span>
                <p className="text-xs text-neutral-500">
                  Keep this safe (pq1:sk:…). Used to sign and edit your posts.
                </p>
              </div>
              <button
                onClick={handleCopyPrivkey}
                className="text-xs border border-neutral-300 dark:border-neutral-700 px-2.5 py-1 hover:border-black dark:hover:border-white transition-colors flex items-center gap-1 font-medium shrink-0"
              >
                {copiedPrivkey ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedPrivkey ? "Copied" : "Copy Secret"}</span>
              </button>
            </div>
          </section>

          {/* Import Private Key Drawer */}
          {showImportForm && (
            <form
              onSubmit={handleImportSubmit}
              className="p-3 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2 animate-fadeIn"
            >
              <div className="font-mono text-xs font-bold text-neutral-700 dark:text-neutral-300">
                Import Secret Key (pq1:sk:...)
              </div>
              <input
                type="text"
                value={importKeyText}
                onChange={(e) => setImportKeyText(e.target.value)}
                placeholder="Paste pq1:sk:... secret key (93 characters)..."
                className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-700 p-2 font-mono text-xs focus:outline-none focus:border-black dark:focus:border-white text-black dark:text-white"
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowImportForm(false)}
                  className="rounded-none text-xs h-7"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="rounded-none text-xs h-7 bg-black text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                >
                  Import Key
                </Button>
              </div>
            </form>
          )}

          {/* Webhooks */}
          <section className="space-y-3 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center justify-between border-b border-neutral-100 dark:border-neutral-900 pb-1.5">
              <span className="font-mono text-xs font-bold uppercase text-neutral-500 flex items-center gap-1.5">
                <Webhook className="w-3.5 h-3.5" />
                <span>Webhooks</span>
              </span>
            </div>
            <WebhooksPanel />
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
